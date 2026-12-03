// -----------------------------------------------------------------------------
// SDK wiring: every Gladys handler of the integration, registered on the
// client passed in (the real `GladysIntegration` in index.js, the SDK's fake
// Gladys in the tests). Call it BEFORE `gladys.connect()`.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { CulliganAuthError } from './culligan.js';
import { normalizeConfig } from './config.js';
import {
  buildDiscoveredDevices,
  createPoller,
  requireSerial,
  setSoftenerValue,
} from './devices/index.js';
import { softenerName } from './devices/softener.js';
import { MESSAGES } from './messages.js';
import { SCENE_ACTIONS } from './scenes.js';
import { createCulliganService } from './service.js';
import { WIDGETS, refreshWidgets } from './widgets.js';

const logger = createLogger({ name: 'app' });

function failureMessage(err) {
  return err instanceof CulliganAuthError ? MESSAGES.authFailed : MESSAGES.cloudUnreachable;
}

/**
 * Register the handlers.
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {{ fetch?: typeof fetch, now?: () => number }} [options] injected in the tests
 */
export function createApp(gladys, { fetch, now } = {}) {
  let config = normalizeConfig();
  const service = createCulliganService(gladys, { fetch, now });
  const pollDevice = createPoller({ now });

  // Last status sent, so a poll does not repeat it every minute.
  let lastStatus = null;
  async function reportStatus(connected, message) {
    const key = JSON.stringify([connected, message ?? null]);
    if (key === lastStatus) {
      return;
    }
    await gladys.setConnectionStatus(connected, message);
    lastStatus = key;
  }

  function applyConfig(raw) {
    config = normalizeConfig(raw);
    service.configure(config);
  }

  /**
   * Read the account, publish its softeners and report the connection.
   * Resolves the softeners found, or null when the account cannot be read.
   */
  async function syncSofteners() {
    if (!service.hasCredentials()) {
      await reportStatus(false, MESSAGES.missingCredentials);
      return null;
    }
    let softeners;
    try {
      softeners = await service.discover();
    } catch (err) {
      logger.error(`Reading the Culligan account failed: ${err.message}`);
      await reportStatus(false, failureMessage(err));
      return null;
    }
    logger.info(`${softeners.length} Culligan softener(s) found`);
    await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, softeners));
    const transports = service.transportEntries();
    if (transports.length > 0) {
      await gladys.publishTransports(transports);
    }
    await reportStatus(true);
    return softeners;
  }

  // --- Discovery -------------------------------------------------------------
  gladys.onScanRequest(async () => {
    await syncSofteners();
  });

  // --- Polling: Gladys polls every softener device once a minute -----------
  gladys.onPoll(async (device) => {
    const serial = requireSerial(gladys, device.external_id);
    const read = await pollDevice(device, config, async () => {
      try {
        await service.refresh(serial);
      } catch (err) {
        await reportStatus(false, failureMessage(err)).catch(() => {});
        throw err;
      }
      await reportStatus(true).catch(() => {});
      refreshWidgets(gladys);
    });
    if (!read) {
      logger.debug(`onPoll skipped (not due) for ${device.external_id}`);
    }
  });

  // --- Commands: vacation mode and bypass switches -----------------------------
  gladys.onSetValue(async (device, feature, value) => {
    logger.info(`onSetValue <- ${feature.external_id} = ${value}`);
    await setSoftenerValue(gladys, service, { device, feature, value });
    refreshWidgets(gladys);
  });

  // --- Configuration screen button -------------------------------------------
  gladys.onAction('test_connection', async () => {
    if (!service.hasCredentials()) {
      return MESSAGES.missingCredentials;
    }
    try {
      await service.testConnection();
    } catch (err) {
      logger.warn(`Connection test failed: ${err.message}`);
      return failureMessage(err);
    }
    const softeners = await syncSofteners();
    if (!softeners || softeners.length === 0) {
      return MESSAGES.noSoftener;
    }
    return MESSAGES.softenersFound(softeners.map((device) => softenerName(device)));
  });

  // --- Scene actions -------------------------------------------------------------
  for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(key, (fields) => handler(gladys, { fields, service, config }));
  }

  // --- Dashboard widgets ---------------------------------------------------------
  for (const [key, widget] of Object.entries(WIDGETS)) {
    gladys.onWidgetGet(key, (request) => widget.get(gladys, { ...request, service, config }));
    gladys.onWidgetAction(key, (actionKey, params, { settings }) =>
      widget.action(gladys, { actionKey, params, settings, service, config }),
    );
  }

  // --- Configuration updated by the user -------------------------------------
  gladys.onConfigUpdated(async (newConfig) => {
    logger.info('onConfigUpdated -> new configuration received');
    applyConfig(newConfig);
    await syncSofteners();
    refreshWidgets(gladys);
  });

  // --- (Re)connection to Gladys ------------------------------------------------
  gladys.on('connected', async () => {
    // A new session of Gladys: send the status again whatever was sent.
    lastStatus = null;
    try {
      applyConfig(await gladys.getConfig());
      await syncSofteners();
      // Nudges sent while the socket was down were dropped: re-sync now.
      refreshWidgets(gladys);
    } catch (err) {
      logger.error('Post-connection initialization failed', err);
      await reportStatus(false, MESSAGES.cloudUnreachable).catch(() => {});
    }
  });

  return { service, getConfig: () => config };
}
