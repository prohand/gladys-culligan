// -----------------------------------------------------------------------------
// In-memory Culligan IoT cloud for the tests: a `fetch` stand-in answering the
// endpoints of src/culligan.js. No network.
// -----------------------------------------------------------------------------

import { CULLIGAN_API_URL, CULLIGAN_APP_ID } from '../src/culligan.js';

export const EMAIL = 'me@example.com';
export const PASSWORD = 'correct horse';
export const SERIAL = 'GBX2-HPRT979WPFARU4HZRMU';

export function smartHe(overrides = {}) {
  return {
    serialNumber: SERIAL,
    name: 'Smart HE',
    model: 'Smart HE gbx2',
    generation: '2',
    protocolVersion: 1,
    swVersion: '2.3.4',
    status: { connection: { online: true, lastUpdate: '2026-12-01T00:00:00Z' } },
    region: { code: 'US' },
    ...overrides,
  };
}

export function smartRo() {
  return {
    serialNumber: 'SRO1-0000AC000W024945974',
    name: 'Smart RO',
    model: 'SRO1',
    status: { connection: { online: true } },
  };
}

// Datapoints of a softener in its nominal state (US gallons).
export function datapoints(overrides = {}) {
  return {
    capacity_remaining_tank_1: 500,
    total_water_usage_today_tank_1: 40,
    average_daily_use: 55,
    total_water_usage_since_install_tank_1: 120000,
    current_flow_rate: 25,
    manual_salt_level_rem_calc: 60,
    days_salt_remaining: 45,
    days_since_last_regen_tank_1: 2,
    total_regens_since_install: 310,
    regen_tonight_pending: 0,
    away_mode: 0,
    actual_state_dealer_bypass: 0,
    time_rem_in_position: 0,
    errors: 0,
    last_regen_date_time_tank_1: '2026-12-01T02:00:00',
    next_regen_date_time: '2026-12-05T02:00:00',
    ...overrides,
  };
}

const response = (status, body) => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => body,
});

/**
 * @param {object} [options]
 * @param {object[]} [options.devices] registry devices
 * @param {Record<string, object>} [options.data] serial -> datapoints
 */
export function createFakeCulligan({ devices = [smartHe()], data } = {}) {
  const cloud = {
    devices,
    data: data ?? { [SERIAL]: datapoints() },
    password: PASSWORD,
    // Every request received: { method, path, body, authorization }
    calls: [],
    tokenCounter: 0,
    validTokens: new Set(),
    expiresIn: 3600,
    commandSuccess: true,
    down: false,
  };

  const issueTokens = () => {
    cloud.tokenCounter += 1;
    const accessToken = `access-${cloud.tokenCounter}`;
    cloud.validTokens.add(accessToken);
    return {
      data: {
        userId: 'user-1',
        accessToken,
        refreshToken: `refresh-${cloud.tokenCounter}`,
        expiresIn: cloud.expiresIn,
        linkedAccounts: {},
      },
    };
  };

  cloud.revokeTokens = () => cloud.validTokens.clear();
  cloud.commands = () => cloud.calls.filter((call) => call.path === '/device/command');

  cloud.fetch = async (url, init = {}) => {
    const path = url.slice(CULLIGAN_API_URL.length);
    const body = init.body ? JSON.parse(init.body) : undefined;
    const authorization = init.headers?.Authorization;
    cloud.calls.push({ method: init.method, path, body, authorization });
    if (cloud.down) {
      return response(503, { error: { message: 'Service unavailable' } });
    }

    if (path === '/auth/login' && init.method === 'POST') {
      if (body.appId !== CULLIGAN_APP_ID) {
        return response(422, { error: { message: 'Invalid appId' } });
      }
      if (body.email !== EMAIL) {
        return response(404, { error: { message: 'User not found' } });
      }
      if (body.password !== cloud.password) {
        return response(401, { error: { message: 'Wrong password' } });
      }
      return response(200, issueTokens());
    }
    if (path === '/auth/login' && init.method === 'PUT') {
      return body.refreshToken?.startsWith('refresh-')
        ? response(200, issueTokens())
        : response(401, { error: { message: 'Invalid refresh token' } });
    }

    const token = authorization?.replace('Bearer ', '');
    if (!cloud.validTokens.has(token)) {
      return response(401, { error: { message: 'INVALID_TOKEN' } });
    }
    if (path === '/device/registry' && init.method === 'GET') {
      return response(200, { data: { devices: cloud.devices } });
    }
    if (path.startsWith('/device/data?') && init.method === 'GET') {
      const serial = new URLSearchParams(path.split('?')[1]).get('serialNumber');
      return cloud.data[serial]
        ? response(200, { data: { datapoints: cloud.data[serial] } })
        : response(404, { error: { message: 'Device not found' } });
    }
    if (path === '/device/command' && init.method === 'POST') {
      return response(200, { success: cloud.commandSuccess });
    }
    return response(404, { error: { message: 'Not found' } });
  };

  return cloud;
}

/**
 * Start the integration against the SDK's fake Gladys and this fake cloud.
 * `clock.advance(ms)` moves the time seen by the integration.
 */
export async function startIntegration({
  createFakeGladys,
  createApp,
  cloud = createFakeCulligan(),
  config = { email: EMAIL, password: PASSWORD },
  devices = [],
} = {}) {
  const clock = { time: Date.parse('2026-12-03T10:00:00Z') };
  clock.now = () => clock.time;
  clock.advance = (ms) => {
    clock.time += ms;
  };
  const gladys = createFakeGladys({ config, devices });
  const app = createApp(gladys, { fetch: cloud.fetch, now: clock.now });
  await gladys.connect();
  return { gladys, cloud, clock, app };
}
