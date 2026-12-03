// -----------------------------------------------------------------------------
// Device type: CULLIGAN WATER SOFTENER
//
// One Gladys device per softener of the Culligan Connect account, keyed by the
// serial number Culligan gives it. The feature keys below are forever: Gladys
// keys the history, the scenes and the dashboards on them.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';

export const DEVICE_TYPE = 'softener';

export const FEATURES = {
  SOFT_WATER_REMAINING: 'soft-water-remaining',
  WATER_TODAY: 'water-today',
  AVERAGE_DAILY_WATER: 'average-daily-water',
  TOTAL_WATER: 'total-water',
  FLOW_RATE: 'flow-rate',
  SALT_LEVEL: 'salt-level',
  SALT_DAYS_REMAINING: 'salt-days-remaining',
  DAYS_SINCE_REGENERATION: 'days-since-regeneration',
  REGENERATION_TONIGHT: 'regeneration-tonight',
  VACATION_MODE: 'vacation-mode',
  BYPASS: 'bypass',
  ERROR: 'error',
  LAST_REGENERATION: 'last-regeneration',
  NEXT_REGENERATION: 'next-regeneration',
};

// Controllable features: the others are read-only.
export const COMMAND_FEATURES = [FEATURES.VACATION_MODE, FEATURES.BYPASS];

const { CATEGORIES, TYPES, UNITS } = {
  CATEGORIES: DEVICE_FEATURE_CATEGORIES,
  TYPES: DEVICE_FEATURE_TYPES,
  UNITS: DEVICE_FEATURE_UNITS,
};

// key -> feature declaration, and the reading it is published from.
// `toState` turns the reading into a Gladys state: a number, or `{ text }`.
const binary = (value) => (value ? 1 : 0);
const text = (value) => ({ text: value ?? '-' });

const FEATURE_DEFINITIONS = [
  {
    key: FEATURES.SOFT_WATER_REMAINING,
    name: 'Soft water remaining',
    category: CATEGORIES.VOLUME_SENSOR,
    type: TYPES.VOLUME_SENSOR.DECIMAL,
    unit: UNITS.LITER,
    min: 0,
    max: 20000,
    reading: 'softWaterRemaining',
  },
  {
    key: FEATURES.WATER_TODAY,
    name: 'Water used today',
    category: CATEGORIES.VOLUME_SENSOR,
    type: TYPES.VOLUME_SENSOR.DECIMAL,
    unit: UNITS.LITER,
    min: 0,
    max: 20000,
    reading: 'waterToday',
  },
  {
    key: FEATURES.AVERAGE_DAILY_WATER,
    name: 'Average daily water use',
    category: CATEGORIES.VOLUME_SENSOR,
    type: TYPES.VOLUME_SENSOR.DECIMAL,
    unit: UNITS.LITER,
    min: 0,
    max: 20000,
    reading: 'averageDailyWater',
  },
  {
    key: FEATURES.TOTAL_WATER,
    name: 'Water softened since install',
    category: CATEGORIES.VOLUME_SENSOR,
    type: TYPES.VOLUME_SENSOR.DECIMAL,
    unit: UNITS.LITER,
    min: 0,
    max: 100000000,
    reading: 'totalWater',
  },
  {
    key: FEATURES.FLOW_RATE,
    name: 'Current flow rate',
    category: CATEGORIES.WATER_VALVE,
    type: TYPES.WATER_VALVE.FLOW,
    unit: UNITS.CUBIC_METER_PER_HOUR,
    min: 0,
    max: 10,
    reading: 'flowRate',
  },
  {
    key: FEATURES.SALT_LEVEL,
    name: 'Salt level',
    category: CATEGORIES.LEVEL_SENSOR,
    type: TYPES.LEVEL_SENSOR.LIQUID_LEVEL_PERCENT,
    unit: UNITS.PERCENT,
    min: 0,
    max: 100,
    reading: 'saltLevel',
  },
  {
    key: FEATURES.SALT_DAYS_REMAINING,
    name: 'Salt days remaining',
    category: CATEGORIES.DURATION,
    type: TYPES.DURATION.INTEGER,
    unit: UNITS.DAYS,
    min: 0,
    max: 365,
    reading: 'saltDaysRemaining',
  },
  {
    key: FEATURES.DAYS_SINCE_REGENERATION,
    name: 'Days since last regeneration',
    category: CATEGORIES.DURATION,
    type: TYPES.DURATION.INTEGER,
    unit: UNITS.DAYS,
    min: 0,
    max: 365,
    reading: 'daysSinceRegeneration',
  },
  {
    key: FEATURES.REGENERATION_TONIGHT,
    name: 'Regeneration tonight',
    category: CATEGORIES.SWITCH,
    type: TYPES.SWITCH.BINARY,
    min: 0,
    max: 1,
    reading: 'regenerationTonight',
    toState: binary,
  },
  {
    key: FEATURES.VACATION_MODE,
    name: 'Vacation mode',
    category: CATEGORIES.SWITCH,
    type: TYPES.SWITCH.BINARY,
    min: 0,
    max: 1,
    readOnly: false,
    reading: 'vacation',
    toState: binary,
  },
  {
    key: FEATURES.BYPASS,
    name: 'Bypass',
    category: CATEGORIES.SWITCH,
    type: TYPES.SWITCH.BINARY,
    min: 0,
    max: 1,
    readOnly: false,
    reading: 'bypass',
    toState: binary,
  },
  {
    key: FEATURES.ERROR,
    name: 'Error code',
    category: CATEGORIES.TEXT,
    type: TYPES.TEXT.TEXT,
    min: 0,
    max: 0,
    keepHistory: false,
    reading: 'error',
    toState: text,
    keepNull: true,
  },
  {
    key: FEATURES.LAST_REGENERATION,
    name: 'Last regeneration',
    category: CATEGORIES.TEXT,
    type: TYPES.TEXT.TEXT,
    min: 0,
    max: 0,
    keepHistory: false,
    reading: 'lastRegeneration',
    toState: text,
  },
  {
    key: FEATURES.NEXT_REGENERATION,
    name: 'Next regeneration',
    category: CATEGORIES.TEXT,
    type: TYPES.TEXT.TEXT,
    min: 0,
    max: 0,
    keepHistory: false,
    reading: 'nextRegeneration',
    toState: text,
  },
];

/** External ids of one softener. */
export function softenerIds(gladys, serialNumber) {
  return gladys.externalIds(DEVICE_TYPE, serialNumber);
}

/**
 * The serial number behind a softener device external_id, or null for an id
 * this integration did not build.
 */
export function serialFromExternalId(gladys, externalId) {
  const prefix = `${gladys.externalId(DEVICE_TYPE)}:`;
  if (typeof externalId !== 'string' || !externalId.startsWith(prefix)) {
    return null;
  }
  const serial = externalId.slice(prefix.length);
  return serial === '' || serial.includes(':') ? null : serial;
}

/** The feature key of a feature external_id of a softener. */
export function featureKeyOf(deviceExternalId, featureExternalId) {
  const prefix = `${deviceExternalId}:`;
  return featureExternalId?.startsWith(prefix) ? featureExternalId.slice(prefix.length) : null;
}

/** Display name: the product name Culligan gives, made unique by the serial. */
export function softenerName(registryDevice) {
  const product = String(registryDevice.name ?? '').trim() || 'Softener';
  const label = product.toLowerCase().startsWith('culligan') ? product : `Culligan ${product}`;
  return `${label} ${String(registryDevice.serialNumber).slice(-4)}`;
}

/** Discovery payload of one softener. */
export function buildSoftenerDevice(gladys, registryDevice) {
  const ids = softenerIds(gladys, registryDevice.serialNumber);
  return {
    name: softenerName(registryDevice),
    external_id: ids.device,
    model: registryDevice.model ? String(registryDevice.model) : undefined,
    should_poll: true,
    poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
    params: [{ name: 'serial_number', value: String(registryDevice.serialNumber) }],
    features: FEATURE_DEFINITIONS.map((definition) => ({
      name: definition.name,
      external_id: ids.feature(definition.key),
      category: definition.category,
      type: definition.type,
      ...(definition.unit ? { unit: definition.unit } : {}),
      min: definition.min,
      max: definition.max,
      read_only: definition.readOnly ?? true,
      has_feedback: false,
      keep_history: definition.keepHistory ?? true,
    })),
  };
}

/**
 * The states to publish for one softener: every reading the softener
 * reported. A missing value is skipped, not published as 0.
 */
export function buildSoftenerStates(gladys, serialNumber, readings) {
  const ids = softenerIds(gladys, serialNumber);
  const states = [];
  for (const definition of FEATURE_DEFINITIONS) {
    const value = readings[definition.reading];
    if ((value === null || value === undefined) && !definition.keepNull) {
      continue;
    }
    const state = definition.toState ? definition.toState(value) : value;
    const entry = { device_feature_external_id: ids.feature(definition.key) };
    if (typeof state === 'object') {
      entry.text = state.text;
    } else {
      entry.state = state;
    }
    states.push(entry);
  }
  return states;
}
