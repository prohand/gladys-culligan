// -----------------------------------------------------------------------------
// Integration configuration.
//
// Filled in by the user in Gladys, from the `config_schema` of
// `gladys-assistant-integration.json`. This module provides the defaults and
// normalizes the received object, so the rest of the code never deals with
// `undefined` or with numbers typed as strings.
// -----------------------------------------------------------------------------

import { SOURCE_UNITS } from './softener.js';

// Defaults: they MUST match the `default` values of the manifest config_schema.
export const DEFAULT_CONFIG = {
  email: '',
  password: '',
  // Units the softener reports its volumes in: US gallons for the Culligan
  // Connect softeners, converted to liters for Gladys.
  source_units: SOURCE_UNITS.IMPERIAL,
  // The `salt_low` scene trigger fires when the salt level drops below it (%).
  salt_alert_percent: 20,
  // Seconds between two reads of a softener. Gladys polls at most once a
  // minute: slower intervals are applied by skipping polls (createPoller in
  // src/devices/index.js).
  poll_frequency: 300,
};

const clamp = (value, min, max, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  return {
    ...DEFAULT_CONFIG,
    email: String(raw.email ?? '').trim(),
    password: String(raw.password ?? ''),
    source_units: Object.values(SOURCE_UNITS).includes(raw.source_units)
      ? raw.source_units
      : DEFAULT_CONFIG.source_units,
    salt_alert_percent: clamp(
      raw.salt_alert_percent ?? DEFAULT_CONFIG.salt_alert_percent,
      1,
      100,
      DEFAULT_CONFIG.salt_alert_percent,
    ),
    poll_frequency: clamp(
      raw.poll_frequency ?? DEFAULT_CONFIG.poll_frequency,
      60,
      3600,
      DEFAULT_CONFIG.poll_frequency,
    ),
  };
}
