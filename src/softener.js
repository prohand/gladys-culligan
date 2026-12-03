// -----------------------------------------------------------------------------
// Softener datapoints -> readings.
//
// The Culligan IoT cloud returns a flat object of datapoints, named as below
// (mapping of the Home Assistant integration, `PROPERTY_VALUE_MAP`). The
// volumes come in US gallons and the flow rate in tenths of gallons per minute
// (setting `source_units`); Gladys has no gallon unit, so they are converted
// to liters and cubic meters per hour here, once.
// -----------------------------------------------------------------------------

export const DATAPOINTS = {
  CAPACITY_REMAINING: 'capacity_remaining_tank_1',
  WATER_TODAY: 'total_water_usage_today_tank_1',
  AVERAGE_DAILY_USE: 'average_daily_use',
  TOTAL_WATER: 'total_water_usage_since_install_tank_1',
  FLOW_RATE: 'current_flow_rate',
  SALT_LEVEL: 'manual_salt_level_rem_calc',
  SALT_DAYS_REMAINING: 'days_salt_remaining',
  DAYS_SINCE_REGENERATION: 'days_since_last_regen_tank_1',
  TOTAL_REGENERATIONS: 'total_regens_since_install',
  REGENERATION_TONIGHT: 'regen_tonight_pending',
  AWAY_MODE: 'away_mode',
  BYPASS: 'actual_state_dealer_bypass',
  TIME_IN_POSITION: 'time_rem_in_position',
  ERRORS: 'errors',
  LAST_REGENERATION: 'last_regen_date_time_tank_1',
  NEXT_REGENERATION: 'next_regen_date_time',
};

export const SOURCE_UNITS = { IMPERIAL: 'imperial', METRIC: 'metric' };

export const MODES = { SOFTENING: 'softening', VACATION: 'vacation', BYPASS: 'bypass' };

export const LITERS_PER_GALLON = 3.785411784;

// `time_rem_in_position` reads 255 while the valve is held in bypass for good.
const PERMANENT_POSITION = 255;

function toNumber(value) {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

const round = (value, decimals) =>
  value === null ? null : Math.round(value * 10 ** decimals) / 10 ** decimals;

// 1 and `true` mean "on"; 0, false and 255 (unset register) mean "off".
function isActive(value) {
  if (value === true) {
    return true;
  }
  const number = toNumber(value);
  return number !== null && number > 0 && number < PERMANENT_POSITION;
}

function toText(value) {
  if (value === null || value === undefined) {
    return null;
  }
  const text = String(value).trim();
  return text === '' ? null : text;
}

/**
 * The error code the softener reports, or null when there is none. The
 * format is not documented: a number, a string or a list, 0 or empty when
 * everything is fine.
 */
export function parseError(value) {
  if (Array.isArray(value)) {
    const codes = value.map(parseError).filter((code) => code !== null);
    return codes.length > 0 ? codes.join(', ') : null;
  }
  if (value && typeof value === 'object') {
    return parseError(Object.values(value));
  }
  const text = toText(value);
  if (text === null || ['0', 'false', 'none', 'null', 'ok'].includes(text.toLowerCase())) {
    return null;
  }
  return text;
}

/**
 * Turn the raw datapoints into the readings published to Gladys.
 * Every value is null when the softener did not report it.
 *
 * @param {Record<string, unknown>} datapoints
 * @param {{ sourceUnits?: string }} [options]
 */
export function parseReadings(datapoints = {}, { sourceUnits = SOURCE_UNITS.IMPERIAL } = {}) {
  const metric = sourceUnits === SOURCE_UNITS.METRIC;
  const volume = (key) => {
    const raw = toNumber(datapoints[key]);
    return raw === null ? null : round(metric ? raw : raw * LITERS_PER_GALLON, 1);
  };

  // Reported in tenths of a unit per minute (gallons, or liters in metric).
  const rawFlow = toNumber(datapoints[DATAPOINTS.FLOW_RATE]);
  const litersPerMinute =
    rawFlow === null ? null : (rawFlow / 10) * (metric ? 1 : LITERS_PER_GALLON);
  const flowRate = litersPerMinute === null ? null : round((litersPerMinute * 60) / 1000, 3);

  const bypassValue = datapoints[DATAPOINTS.BYPASS];
  const timeInPosition = toNumber(datapoints[DATAPOINTS.TIME_IN_POSITION]);
  const vacation = isActive(datapoints[DATAPOINTS.AWAY_MODE]);
  const bypass = isActive(bypassValue) || timeInPosition === PERMANENT_POSITION;
  const bypassPermanent =
    bypass && (toNumber(bypassValue) === 6 || timeInPosition === PERMANENT_POSITION);

  let mode = MODES.SOFTENING;
  if (vacation) {
    mode = MODES.VACATION;
  } else if (bypass) {
    mode = MODES.BYPASS;
  }

  const saltLevel = toNumber(datapoints[DATAPOINTS.SALT_LEVEL]);
  const regenerationTonight = datapoints[DATAPOINTS.REGENERATION_TONIGHT];

  return {
    softWaterRemaining: volume(DATAPOINTS.CAPACITY_REMAINING),
    waterToday: volume(DATAPOINTS.WATER_TODAY),
    averageDailyWater: volume(DATAPOINTS.AVERAGE_DAILY_USE),
    totalWater: volume(DATAPOINTS.TOTAL_WATER),
    flowRate,
    saltLevel: saltLevel === null ? null : Math.min(100, Math.max(0, saltLevel)),
    saltDaysRemaining: toNumber(datapoints[DATAPOINTS.SALT_DAYS_REMAINING]),
    daysSinceRegeneration: toNumber(datapoints[DATAPOINTS.DAYS_SINCE_REGENERATION]),
    totalRegenerations: toNumber(datapoints[DATAPOINTS.TOTAL_REGENERATIONS]),
    regenerationTonight:
      regenerationTonight === undefined || regenerationTonight === null
        ? null
        : isActive(regenerationTonight),
    vacation,
    bypass,
    bypassPermanent,
    bypassMinutesRemaining:
      bypass && !bypassPermanent && timeInPosition !== null && timeInPosition > 0
        ? timeInPosition
        : null,
    mode,
    error: parseError(datapoints[DATAPOINTS.ERRORS]),
    lastRegeneration: toText(datapoints[DATAPOINTS.LAST_REGENERATION]),
    nextRegeneration: toText(datapoints[DATAPOINTS.NEXT_REGENERATION]),
  };
}
