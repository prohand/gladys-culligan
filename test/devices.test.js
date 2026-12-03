import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildDiscoveredDevices, createPoller, requireSerial } from '../src/devices/index.js';
import {
  FEATURES,
  buildSoftenerDevice,
  buildSoftenerStates,
  featureKeyOf,
  serialFromExternalId,
  softenerIds,
  softenerName,
} from '../src/devices/softener.js';
import { parseReadings } from '../src/softener.js';
import { SERIAL, datapoints, smartHe } from './fakeCulligan.js';

const gladys = createFakeGladys();

test('one device per softener, keyed by its serial number', () => {
  const second = smartHe({ serialNumber: 'GBX2-OTHER0000000000001' });
  const devices = buildDiscoveredDevices(gladys, [smartHe(), second]);
  assert.equal(devices.length, 2);
  assert.equal(devices[0].external_id, gladys.externalIds('softener', SERIAL).device);
  assert.deepEqual(devices[0].params, [{ name: 'serial_number', value: SERIAL }]);
  assert.equal(devices[0].name, 'Culligan Smart HE ZRMU');
  assert.notEqual(devices[0].name, devices[1].name);
});

test('the external ids never change (Gladys keys history and scenes on them)', () => {
  const device = buildSoftenerDevice(gladys, smartHe());
  assert.equal(device.external_id, `ext:test-integration:softener:${SERIAL}`);
  assert.deepEqual(
    device.features.map((feature) => feature.external_id.split(':').at(-1)),
    [
      'soft-water-remaining',
      'water-today',
      'average-daily-water',
      'total-water',
      'flow-rate',
      'salt-level',
      'salt-days-remaining',
      'days-since-regeneration',
      'regeneration-tonight',
      'vacation-mode',
      'bypass',
      'error',
      'last-regeneration',
      'next-regeneration',
    ],
  );
});

test('Gladys accepts the discovery payload', async () => {
  // The SDK fake checks it like the host API: external_id prefix, known
  // category/type/unit, poll_frequency, and the NOT NULL feature columns.
  const fresh = createFakeGladys();
  await fresh.publishDiscoveredDevices(buildDiscoveredDevices(fresh, [smartHe()]));
  assert.equal(fresh.fake.discoveredDevices.length, 1);
});

test('every feature carries the columns Gladys needs to create it', () => {
  const device = buildSoftenerDevice(gladys, smartHe());
  for (const feature of device.features) {
    const where = feature.external_id;
    assert.ok(typeof feature.name === 'string' && feature.name.length > 0, `${where}: name`);
    assert.ok(Number.isFinite(feature.min), `${where}: min`);
    assert.ok(Number.isFinite(feature.max), `${where}: max`);
    assert.ok(feature.min <= feature.max, `${where}: min must not exceed max`);
    assert.equal(typeof feature.read_only, 'boolean', `${where}: read_only`);
    assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
    if (feature.type === DEVICE_FEATURE_TYPES.SWITCH.BINARY) {
      assert.deepEqual([feature.min, feature.max], [0, 1], `${where}: binary range`);
    }
    if (feature.category === DEVICE_FEATURE_CATEGORIES.TEXT) {
      assert.deepEqual([feature.min, feature.max], [0, 0], `${where}: text range`);
    }
  }
});

test('only the vacation mode and the bypass are controllable', () => {
  const device = buildSoftenerDevice(gladys, smartHe());
  const writable = device.features.filter((feature) => !feature.read_only);
  assert.deepEqual(
    writable.map((feature) => featureKeyOf(device.external_id, feature.external_id)),
    [FEATURES.VACATION_MODE, FEATURES.BYPASS],
  );
});

test('the softener is polled once a minute by Gladys', () => {
  const device = buildSoftenerDevice(gladys, smartHe());
  assert.equal(device.should_poll, true);
  assert.equal(device.poll_frequency, DEVICE_POLL_FREQUENCIES.EVERY_MINUTES);
});

test('the serial number is read back from the external id', () => {
  const ids = softenerIds(gladys, SERIAL);
  assert.equal(serialFromExternalId(gladys, ids.device), SERIAL);
  assert.equal(requireSerial(gladys, ids.device), SERIAL);
  assert.equal(serialFromExternalId(gladys, ids.feature('bypass')), null);
  assert.equal(serialFromExternalId(gladys, 'ext:other:softener:X'), null);
  assert.equal(serialFromExternalId(gladys, undefined), null);
  assert.throws(() => requireSerial(gladys, 'nope'), /Unknown Culligan softener/);
});

test('the states Gladys accepts, without the values the softener did not report', async () => {
  const fresh = createFakeGladys();
  const states = buildSoftenerStates(fresh, SERIAL, parseReadings(datapoints()));
  await fresh.publishStates(states);
  const ids = softenerIds(fresh, SERIAL);
  assert.equal(fresh.fake.lastState(ids.feature(FEATURES.SALT_LEVEL)), 60);
  assert.equal(fresh.fake.lastState(ids.feature(FEATURES.VACATION_MODE)), 0);

  const partial = buildSoftenerStates(fresh, SERIAL, parseReadings({ away_mode: 1 }));
  const keys = partial.map((state) => state.device_feature_external_id.split(':').at(-1));
  assert.ok(!keys.includes(FEATURES.SALT_LEVEL), 'no salt level reported, none published');
  assert.ok(keys.includes(FEATURES.ERROR), 'the error code is cleared even when absent');
});

test('the device name falls back to a generic one', () => {
  assert.equal(softenerName({ serialNumber: 'ABCDEFGH' }), 'Culligan Softener EFGH');
  assert.equal(
    softenerName({ serialNumber: '1234', name: 'Culligan Smart' }),
    'Culligan Smart 1234',
  );
});

test('the poller reads at the interval of the configuration', async () => {
  let time = 0;
  const pollDevice = createPoller({ now: () => time });
  const device = { external_id: 'ext:test-integration:softener:A' };
  const config = { poll_frequency: 300 };
  let reads = 0;
  const read = async () => {
    reads += 1;
  };

  assert.equal(await pollDevice(device, config, read), true);
  time += 60_000;
  assert.equal(await pollDevice(device, config, read), false);
  time += 240_000 - 5; // ticks drift by a few milliseconds
  assert.equal(await pollDevice(device, config, read), true);
  assert.equal(reads, 2);
});

test('a failed read is retried at the next poll', async () => {
  const pollDevice = createPoller({ now: () => 0 });
  const device = { external_id: 'ext:test-integration:softener:A' };
  await assert.rejects(
    pollDevice(device, { poll_frequency: 300 }, async () => {
      throw new Error('cloud down');
    }),
  );
  assert.equal(await pollDevice(device, { poll_frequency: 300 }, async () => {}), true);
});
