import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LITERS_PER_GALLON, MODES, parseError, parseReadings } from '../src/softener.js';
import { datapoints } from './fakeCulligan.js';

test('converts the gallons to liters and the flow rate to m³/h', () => {
  const readings = parseReadings(datapoints());
  assert.equal(readings.softWaterRemaining, Math.round(500 * LITERS_PER_GALLON * 10) / 10);
  assert.equal(readings.waterToday, 151.4);
  assert.equal(readings.averageDailyWater, 208.2);
  assert.equal(readings.totalWater, 454249.4);
  // 25 tenths of gpm = 2.5 gpm = 9.46 L/min = 0.568 m³/h
  assert.equal(readings.flowRate, 0.568);
});

test('keeps the volumes as they are when the softener reports liters', () => {
  const readings = parseReadings(datapoints(), { sourceUnits: 'metric' });
  assert.equal(readings.softWaterRemaining, 500);
  assert.equal(readings.flowRate, 0.15); // 2.5 L/min
});

test('reads the salt, the regenerations and the dates', () => {
  const readings = parseReadings(datapoints());
  assert.equal(readings.saltLevel, 60);
  assert.equal(readings.saltDaysRemaining, 45);
  assert.equal(readings.daysSinceRegeneration, 2);
  assert.equal(readings.totalRegenerations, 310);
  assert.equal(readings.regenerationTonight, false);
  assert.equal(readings.lastRegeneration, '2026-12-01T02:00:00');
  assert.equal(readings.nextRegeneration, '2026-12-05T02:00:00');
  assert.equal(readings.error, null);
});

test('a missing datapoint is null, never 0', () => {
  const readings = parseReadings({});
  assert.equal(readings.softWaterRemaining, null);
  assert.equal(readings.flowRate, null);
  assert.equal(readings.saltLevel, null);
  assert.equal(readings.regenerationTonight, null);
  assert.equal(readings.mode, MODES.SOFTENING);
});

test('numbers sent as strings are read', () => {
  const readings = parseReadings(datapoints({ manual_salt_level_rem_calc: '35', away_mode: '1' }));
  assert.equal(readings.saltLevel, 35);
  assert.equal(readings.vacation, true);
});

test('the mode follows the vacation and bypass datapoints', () => {
  assert.equal(parseReadings(datapoints()).mode, MODES.SOFTENING);
  assert.equal(parseReadings(datapoints({ away_mode: 1 })).mode, MODES.VACATION);
  // 255 is an unset register, not "on".
  assert.equal(parseReadings(datapoints({ away_mode: 255 })).mode, MODES.SOFTENING);

  const permanent = parseReadings(datapoints({ actual_state_dealer_bypass: 6 }));
  assert.equal(permanent.mode, MODES.BYPASS);
  assert.equal(permanent.bypassPermanent, true);
  assert.equal(permanent.bypassMinutesRemaining, null);

  const held = parseReadings(datapoints({ time_rem_in_position: 255 }));
  assert.equal(held.bypass, true);
  assert.equal(held.bypassPermanent, true);

  const timed = parseReadings(
    datapoints({ actual_state_dealer_bypass: 2, time_rem_in_position: 42 }),
  );
  assert.equal(timed.mode, MODES.BYPASS);
  assert.equal(timed.bypassPermanent, false);
  assert.equal(timed.bypassMinutesRemaining, 42);

  // Vacation wins over bypass, like in the Culligan app.
  const both = parseReadings(datapoints({ away_mode: 1, actual_state_dealer_bypass: 6 }));
  assert.equal(both.mode, MODES.VACATION);
});

test('the salt level stays within 0-100 %', () => {
  assert.equal(parseReadings(datapoints({ manual_salt_level_rem_calc: 140 })).saltLevel, 100);
  assert.equal(parseReadings(datapoints({ manual_salt_level_rem_calc: -3 })).saltLevel, 0);
});

test('error codes: none for 0 or empty, the code(s) otherwise', () => {
  assert.equal(parseError(0), null);
  assert.equal(parseError('0'), null);
  assert.equal(parseError(''), null);
  assert.equal(parseError([]), null);
  assert.equal(parseError(null), null);
  assert.equal(parseError(12), '12');
  assert.equal(parseError('E3'), 'E3');
  assert.equal(parseError([0, 'E3', 7]), 'E3, 7');
  assert.equal(parseError({ a: 'E1' }), 'E1');
});
