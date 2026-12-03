// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`), registered by src/app.js with
// `gladys.onSceneAction(key, ...)`.
//
// `fields` arrive resolved and validated by the core; `device` is the softener
// external_id the user picked. Each handler resolves the declared `outputs`.
// Throwing fails this action only: the scene logs it and continues.
// No handler fires a scene event (a scene bound to it would loop).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { requireSerial } from './devices/index.js';

const logger = createLogger({ name: 'scenes' });

// Scalars only: the outputs the following actions of the scene can read.
function readingsOutputs(snapshot) {
  const readings = snapshot?.readings ?? {};
  return {
    salt_level: readings.saltLevel ?? null,
    salt_days_remaining: readings.saltDaysRemaining ?? null,
    soft_water_remaining: readings.softWaterRemaining ?? null,
    water_today: readings.waterToday ?? null,
    mode: readings.mode ?? null,
    online: snapshot?.online ?? false,
  };
}

export const SCENE_ACTIONS = {
  async set_vacation_mode(gladys, { fields, service }) {
    const serial = requireSerial(gladys, fields.device);
    const enabled = fields.enabled !== false;
    logger.info(`Scene action set_vacation_mode <- ${fields.device} = ${enabled}`);
    await service.setVacationMode(serial, enabled);
    return { vacation_mode: enabled };
  },

  async start_bypass(gladys, { fields, service }) {
    const serial = requireSerial(gladys, fields.device);
    const duration = Number(fields.duration_minutes) || 0;
    logger.info(`Scene action start_bypass <- ${fields.device} (${duration || 'permanent'})`);
    await service.startBypass(serial, duration);
    return { bypass: true };
  },

  async stop_bypass(gladys, { fields, service }) {
    const serial = requireSerial(gladys, fields.device);
    logger.info(`Scene action stop_bypass <- ${fields.device}`);
    await service.stopBypass(serial);
    return { bypass: false };
  },

  async refresh_softener(gladys, { fields, service }) {
    const serial = requireSerial(gladys, fields.device);
    logger.info(`Scene action refresh_softener <- ${fields.device}`);
    return readingsOutputs(await service.refresh(serial, { emitEvents: false }));
  },
};
