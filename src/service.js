// -----------------------------------------------------------------------------
// Culligan service: the state the integration keeps between two polls.
//
//   - the Culligan cloud client, rebuilt when the credentials change;
//   - the account registry (softeners, online flag), cached a short while so
//     the polls of several softeners share one request;
//   - the last readings of every softener (dashboard widget, scene actions);
//   - the previous readings the scene triggers compare against.
// -----------------------------------------------------------------------------

import { createLogger, DEVICE_TRANSPORTS } from '@gladysassistant/integration-sdk';
import { CulliganClient, isOnline, softenersOf } from './culligan.js';
import { MODES, parseReadings } from './softener.js';
import { COMMAND_FEATURES, buildSoftenerStates, softenerIds } from './devices/softener.js';
import { detectSceneEvents } from './triggers.js';

const logger = createLogger({ name: 'culligan' });

// The polls of several softeners in the same minute share one registry read.
const REGISTRY_MAX_AGE_MS = 30_000;

// Re-send an unchanged value once this old, so Gladys keeps it recently dated.
const STATE_HEARTBEAT_MS = 30 * 60 * 1000;

export function createCulliganService(gladys, { fetch, now = Date.now } = {}) {
  let config = null;
  let client = null;
  let registry = { devices: [], readAt: 0 };
  // serial -> { readings, updatedAt }
  const latest = new Map();
  // serial -> { readings, online } the scene triggers compare against
  const previous = new Map();
  // serial -> last online flag published as a transport
  const onlineBySerial = new Map();

  function hasCredentials() {
    return Boolean(config?.email && config?.password);
  }

  function getClient() {
    if (!hasCredentials()) {
      throw new Error('The Culligan e-mail and password are not set');
    }
    return client;
  }

  async function readRegistry({ maxAgeMs = REGISTRY_MAX_AGE_MS } = {}) {
    if (registry.readAt > 0 && now() - registry.readAt < maxAgeMs) {
      return registry.devices;
    }
    const devices = softenersOf(await getClient().getDevices());
    registry = { devices, readAt: now() };
    return devices;
  }

  function registryEntry(serial) {
    return registry.devices.find((device) => device.serialNumber === serial) ?? null;
  }

  return {
    /** Apply a (new) configuration; new credentials start a new session. */
    configure(newConfig) {
      const credentialsChanged =
        !config || config.email !== newConfig.email || config.password !== newConfig.password;
      config = newConfig;
      if (credentialsChanged) {
        client = hasCredentials()
          ? new CulliganClient({ email: config.email, password: config.password, fetch, now })
          : null;
        registry = { devices: [], readAt: 0 };
        latest.clear();
        previous.clear();
        onlineBySerial.clear();
      }
    },

    hasCredentials,

    /** The softeners of the account, read fresh from the cloud. */
    async discover() {
      return readRegistry({ maxAgeMs: 0 });
    },

    /** The softeners known from the last registry read. */
    knownSofteners() {
      return registry.devices;
    },

    /** Last readings of a softener, or null before its first poll. */
    latest(serial) {
      return latest.get(serial) ?? null;
    },

    /** Online flag of a softener from the last registry read (null: unknown). */
    isOnline(serial) {
      const entry = registryEntry(serial);
      return entry ? isOnline(entry) : null;
    },

    /** The publishTransports entries of the known softeners. */
    transportEntries() {
      return registry.devices.map((device) => ({
        external_id: softenerIds(gladys, device.serialNumber).device,
        transport: isOnline(device) ? DEVICE_TRANSPORTS.CLOUD : DEVICE_TRANSPORTS.UNREACHABLE,
      }));
    },

    /**
     * Read one softener and publish its states.
     *
     * `emitEvents: false` (a scene action) publishes the states without
     * touching what the triggers compare against: the next poll still sees
     * the change and fires it, and no event is fired by an action.
     */
    async refresh(serial, { emitEvents = true } = {}) {
      const cloud = getClient();
      await readRegistry();
      const entry = registryEntry(serial);
      const online = entry ? isOnline(entry) : false;

      if (onlineBySerial.get(serial) !== online) {
        onlineBySerial.set(serial, online);
        await gladys.publishTransports([
          {
            external_id: softenerIds(gladys, serial).device,
            transport: online ? DEVICE_TRANSPORTS.CLOUD : DEVICE_TRANSPORTS.UNREACHABLE,
          },
        ]);
      }

      if (!entry) {
        // Removed from the Culligan account: shown unreachable, nothing to read.
        logger.warn('A softener created in Gladys is no longer on the Culligan account');
        return latest.get(serial) ?? null;
      }

      if (online) {
        // Ask the softener to push fresh telemetry, like the mobile app does.
        // The push is asynchronous: the read below returns the last pushed
        // values, the fresh ones land by the next poll.
        await cloud.requestTelemetry(serial).catch((err) => {
          logger.debug(`telemetry.get refused for a softener: ${err.message}`);
        });
      }
      const readings = parseReadings(await cloud.getDeviceData(serial), {
        sourceUnits: config.source_units,
      });
      latest.set(serial, { readings, online, updatedAt: new Date(now()).toISOString() });
      await gladys.publishChangedStates(buildSoftenerStates(gladys, serial, readings), {
        heartbeat: STATE_HEARTBEAT_MS,
      });

      if (emitEvents) {
        const events = detectSceneEvents(previous.get(serial), { readings, online }, config);
        previous.set(serial, { readings, online });
        const device = softenerIds(gladys, serial).device;
        for (const { key, data } of events) {
          logger.info(`Scene event ${key} for ${device}`);
          await gladys.publishSceneEvent(key, { device, ...data });
        }
      }
      return latest.get(serial);
    },

    /**
     * Run a command, then reflect its expected result at once (states, last
     * readings, trigger baseline): a change made from Gladys fires no scene
     * event, and the next poll confirms it.
     */
    async command(serial, run, patch) {
      await run(getClient());
      const ids = softenerIds(gladys, serial);
      const apply = (snapshot) =>
        snapshot ? { ...snapshot, readings: { ...snapshot.readings, ...patch } } : snapshot;
      if (latest.has(serial)) {
        latest.set(serial, apply(latest.get(serial)));
      }
      if (previous.has(serial)) {
        previous.set(serial, apply(previous.get(serial)));
      }
      const commandFeatures = COMMAND_FEATURES.map((key) => ids.feature(key));
      const states = buildSoftenerStates(gladys, serial, patch).filter((state) =>
        commandFeatures.includes(state.device_feature_external_id),
      );
      if (states.length > 0) {
        await gladys.publishChangedStates(states);
      }
    },

    setVacationMode(serial, enabled) {
      return this.command(serial, (cloud) => cloud.setAwayMode(serial, enabled), {
        vacation: enabled,
        ...modePatch(latest.get(serial)?.readings, { vacation: enabled }),
      });
    },

    startBypass(serial, durationMinutes) {
      return this.command(serial, (cloud) => cloud.startBypass(serial, durationMinutes), {
        bypass: true,
        ...modePatch(latest.get(serial)?.readings, { bypass: true }),
      });
    },

    stopBypass(serial) {
      return this.command(serial, (cloud) => cloud.stopBypass(serial), {
        bypass: false,
        bypassMinutesRemaining: null,
        ...modePatch(latest.get(serial)?.readings, { bypass: false }),
      });
    },

    /** Sign in and list the softeners (Configuration screen test button). */
    async testConnection() {
      const cloud = getClient();
      await cloud.login();
      return this.discover();
    },
  };
}

// The mode after a command, from the flags the command changes.
function modePatch(readings, change) {
  const vacation = change.vacation ?? readings?.vacation ?? false;
  const bypass = change.bypass ?? readings?.bypass ?? false;
  let mode = MODES.SOFTENING;
  if (vacation) {
    mode = MODES.VACATION;
  } else if (bypass) {
    mode = MODES.BYPASS;
  }
  return { mode };
}
