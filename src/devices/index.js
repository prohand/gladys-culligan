// -----------------------------------------------------------------------------
// Device registry.
//
// The integration has a single device type, the softener: one Gladys device
// per softener of the Culligan Connect account. The helpers below are the
// glue between the Gladys handlers and that device type.
// -----------------------------------------------------------------------------

import { DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { FEATURES, buildSoftenerDevice, featureKeyOf, serialFromExternalId } from './softener.js';

/** Discovery payload: every softener of the account. */
export function buildDiscoveredDevices(gladys, registryDevices) {
  return registryDevices.map((device) => buildSoftenerDevice(gladys, device));
}

/**
 * Serial number of a softener the user picked (a `"source": "devices"`
 * field) or that Gladys sends (onPoll, onSetValue). Throws on any other id.
 */
export function requireSerial(gladys, deviceExternalId) {
  const serial = serialFromExternalId(gladys, deviceExternalId);
  if (!serial) {
    throw new Error(`Unknown Culligan softener: ${deviceExternalId}`);
  }
  return serial;
}

/** Run the command behind a controllable feature (onSetValue). */
export async function setSoftenerValue(gladys, service, { device, feature, value }) {
  const serial = requireSerial(gladys, device.external_id);
  const key = featureKeyOf(device.external_id, feature.external_id);
  const on = Number(value) === 1;
  if (key === FEATURES.VACATION_MODE) {
    return service.setVacationMode(serial, on);
  }
  if (key === FEATURES.BYPASS) {
    return on ? service.startBypass(serial) : service.stopBypass(serial);
  }
  throw new Error(`The feature ${feature.external_id} is read-only`);
}

// Gladys' poll ticks drift by a few milliseconds: a read due within the next
// half-minute runs now, so a 300 s interval does not slip to 360 s.
const POLL_TOLERANCE_MS = DEVICE_POLL_FREQUENCIES.EVERY_MINUTES / 2;

/**
 * Create the `onPoll` dispatcher, at the refresh interval the user chose
 * (`poll_frequency`, in seconds). Gladys polls once a minute; the slower
 * interval is applied by skipping the polls in between, so the user can
 * change it without re-creating the devices.
 *
 * Resolves `true` when the softener was read, `false` when the poll was
 * skipped. A read that throws is retried at the next poll.
 */
export function createPoller({ now = Date.now } = {}) {
  const lastReads = new Map();
  return async function pollDevice(device, config, read) {
    const time = now();
    const lastRead = lastReads.get(device.external_id);
    if (
      lastRead !== undefined &&
      time - lastRead < config.poll_frequency * 1000 - POLL_TOLERANCE_MS
    ) {
      return false;
    }
    await read();
    lastReads.set(device.external_id, time);
    return true;
  };
}
