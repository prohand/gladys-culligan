// -----------------------------------------------------------------------------
// Culligan IoT cloud client.
//
// The Culligan Connect app (Smart HE, Smart Modernity softeners) talks to the
// "uniapi" of Culligan IoT. The endpoints and the public application id below
// are the ones the Home Assistant integration uses (rewardone/culligan); the
// softener has no documented local API, so everything goes through the cloud.
//
//   POST /auth/login       { email, password, appId }   -> tokens
//   PUT  /auth/login       { refreshToken, appId }      -> fresh tokens
//   GET  /device/registry                               -> the account's devices
//   GET  /device/data?serialNumber=...                  -> the datapoints
//   POST /device/command   { command, serialNumber, protocolVersion, params }
//
// Credentials and tokens stay in memory and are never logged.
// -----------------------------------------------------------------------------

export const CULLIGAN_API_URL = 'https://uniapi.culliganiot.com/api/v1';

// Application id of the Culligan Connect app, the one the official app sends.
export const CULLIGAN_APP_ID = 'OAhRjZjfBSwKLV8MTCjscAdoyJKzjxQW';

// Renew the access token this long before it expires.
const TOKEN_MARGIN_MS = 10 * 60 * 1000;

const DEFAULT_TIMEOUT_MS = 20_000;

export const COMMANDS = {
  TELEMETRY: 'telemetry.get',
  AWAY_MODE: 'awayMode.set',
  BYPASS_TIMED: 'bypass.timed.on',
  BYPASS_PERMANENT: 'bypass.permanent.on',
  BYPASS_OFF: 'bypass.off',
};

// Timed bypass bounds accepted by the softener, in minutes.
export const BYPASS_MIN_MINUTES = 1;
export const BYPASS_MAX_MINUTES = 90;

/** The account was refused: wrong e-mail or password. */
export class CulliganAuthError extends Error {
  constructor(message = 'Culligan refused the e-mail or the password') {
    super(message);
    this.name = 'CulliganAuthError';
  }
}

/** Any other answer of the Culligan cloud that is not a success. */
export class CulliganApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'CulliganApiError';
    this.status = status;
  }
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export class CulliganClient {
  /**
   * @param {object} options
   * @param {string} options.email - Culligan Connect account e-mail.
   * @param {string} options.password - Culligan Connect account password.
   * @param {typeof fetch} [options.fetch] - injected in the tests.
   * @param {() => number} [options.now]
   * @param {number} [options.timeoutMs]
   * @param {string} [options.baseUrl]
   */
  constructor({
    email,
    password,
    fetch = globalThis.fetch,
    now = Date.now,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    baseUrl = CULLIGAN_API_URL,
  }) {
    this.email = email;
    this.password = password;
    this.fetch = fetch;
    this.now = now;
    this.timeoutMs = timeoutMs;
    this.baseUrl = baseUrl;
    this.session = null;
  }

  async #call(method, path, { body, token } = {}) {
    const headers = { Accept: 'application/json' };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const response = await this.fetch(`${this.baseUrl}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    return { status: response.status, ok: response.ok, json: await readJson(response) };
  }

  #storeSession(json) {
    const data = json?.data;
    if (!data?.accessToken) {
      throw new CulliganApiError('Culligan returned no access token', 200);
    }
    const expiresIn = Number(data.expiresIn) || 3600;
    this.session = {
      accessToken: data.accessToken,
      refreshToken: data.refreshToken ?? this.session?.refreshToken ?? null,
      expiresAt: this.now() + expiresIn * 1000,
    };
  }

  /** Sign in with the e-mail and the password. */
  async login() {
    if (!this.email || !this.password) {
      throw new CulliganAuthError('The Culligan e-mail and password are not set');
    }
    this.session = null;
    const { status, ok, json } = await this.#call('POST', '/auth/login', {
      body: { email: this.email, password: this.password, appId: CULLIGAN_APP_ID },
    });
    // The server answers 404 for an unknown account, 401 for a wrong
    // password and 422 for an e-mail it cannot parse.
    if ([401, 403, 404, 422].includes(status)) {
      throw new CulliganAuthError();
    }
    if (!ok) {
      throw new CulliganApiError(`Culligan sign-in failed (HTTP ${status})`, status);
    }
    this.#storeSession(json);
  }

  /** Renew the access token with the refresh token. */
  async refresh() {
    if (!this.session?.refreshToken) {
      return this.login();
    }
    const { ok, json } = await this.#call('PUT', '/auth/login', {
      body: { refreshToken: this.session.refreshToken, appId: CULLIGAN_APP_ID },
    });
    if (!ok) {
      // A refused refresh token is not fatal: sign in again.
      return this.login();
    }
    this.#storeSession(json);
  }

  async #ensureToken() {
    if (!this.session) {
      await this.login();
    } else if (this.now() > this.session.expiresAt - TOKEN_MARGIN_MS) {
      await this.refresh();
    }
    return this.session.accessToken;
  }

  /**
   * Authenticated request. The server can revoke a token before its expiry
   * (a sign-in from the mobile app does): a 401 signs in again, once.
   */
  async request(method, path, body) {
    let result = await this.#call(method, path, { body, token: await this.#ensureToken() });
    if (result.status === 401) {
      await this.login();
      result = await this.#call(method, path, { body, token: this.session.accessToken });
    }
    if (result.status === 401) {
      throw new CulliganAuthError();
    }
    if (!result.ok) {
      throw new CulliganApiError(
        `Culligan request ${method} ${path.split('?')[0]} failed (HTTP ${result.status})`,
        result.status,
      );
    }
    return result.json ?? {};
  }

  /** The devices of the account, as the registry describes them. */
  async getDevices() {
    const json = await this.request('GET', '/device/registry');
    return Array.isArray(json?.data?.devices) ? json.data.devices : [];
  }

  /** The current datapoints of one device (a flat object). */
  async getDeviceData(serialNumber) {
    const json = await this.request(
      'GET',
      `/device/data?serialNumber=${encodeURIComponent(serialNumber)}`,
    );
    const datapoints = json?.data?.datapoints;
    return datapoints && typeof datapoints === 'object' ? datapoints : {};
  }

  /** Send a command; resolves when Culligan accepted it. */
  async sendCommand(serialNumber, command, params) {
    const body = { command, serialNumber, protocolVersion: 1 };
    if (params !== undefined) {
      body.params = params;
    }
    const json = await this.request('POST', '/device/command', body);
    if (json?.success !== true) {
      throw new CulliganApiError(`Culligan refused the command ${command}`, 200);
    }
    return true;
  }

  /** Ask the softener to push fresh telemetry (what the mobile app does). */
  requestTelemetry(serialNumber) {
    return this.sendCommand(serialNumber, COMMANDS.TELEMETRY);
  }

  setAwayMode(serialNumber, active) {
    return this.sendCommand(serialNumber, COMMANDS.AWAY_MODE, { active: active ? 1 : 0 });
  }

  /**
   * Put the softener in bypass: permanent without a duration, timed (1 to 90
   * minutes) with one.
   */
  startBypass(serialNumber, durationMinutes) {
    if (!durationMinutes) {
      return this.sendCommand(serialNumber, COMMANDS.BYPASS_PERMANENT, { active: 1 });
    }
    const duration = Math.min(
      BYPASS_MAX_MINUTES,
      Math.max(BYPASS_MIN_MINUTES, Math.round(durationMinutes)),
    );
    return this.sendCommand(serialNumber, COMMANDS.BYPASS_TIMED, { active: 1, duration });
  }

  stopBypass(serialNumber) {
    return this.sendCommand(serialNumber, COMMANDS.BYPASS_OFF, { active: 1 });
  }
}

/**
 * Smart RO (reverse osmosis) systems share the account registry: they are not
 * softeners, and Culligan does not document their commands. Same rules as the
 * Home Assistant integration.
 */
export function isReverseOsmosis(registryDevice) {
  const name = String(registryDevice?.name ?? '').toLowerCase();
  const model = String(registryDevice?.model ?? '').toLowerCase();
  const serial = String(registryDevice?.serialNumber ?? '').toLowerCase();
  return (
    name.includes('smart ro') ||
    name.includes('reverse osmosis') ||
    model.startsWith('sro') ||
    serial.startsWith('sro')
  );
}

/** The softeners of a registry answer. */
export function softenersOf(registryDevices) {
  return registryDevices.filter(
    (device) => typeof device?.serialNumber === 'string' && !isReverseOsmosis(device),
  );
}

/** Whether the registry says the device is connected to the cloud. */
export function isOnline(registryDevice) {
  return Boolean(registryDevice?.status?.connection?.online);
}
