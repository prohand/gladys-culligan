import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { createApp } from '../src/app.js';
import { COMMANDS } from '../src/culligan.js';
import { softenerIds } from '../src/devices/softener.js';
import { CONNECTION_STATES, SCENE_TRIGGERS, detectSceneEvents } from '../src/triggers.js';
import { parseReadings } from '../src/softener.js';
import { SERIAL, datapoints, smartHe, startIntegration } from './fakeCulligan.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const declarationOf = (list, key) => manifest[list].find((entry) => entry.key === key);
const config = { salt_alert_percent: 20 };
const snapshot = (overrides = {}, online = true) => ({
  readings: parseReadings(datapoints(overrides)),
  online,
});

const start = (options = {}) => startIntegration({ createFakeGladys, createApp, ...options });

// Poll the softener, change its datapoints, poll again (past the interval).
async function pollTwice({ gladys, cloud, clock }, change) {
  const [device] = gladys.fake.discoveredDevices;
  await gladys.fake.poll(device);
  change(cloud);
  clock.advance(300_000);
  await gladys.fake.poll(device);
}

// --- Triggers ------------------------------------------------------------------

test('the first poll fires nothing: there is nothing to compare with', () => {
  assert.deepEqual(detectSceneEvents(undefined, snapshot({ errors: 'E3' }), config), []);
});

test('nothing changed, nothing fired', () => {
  assert.deepEqual(detectSceneEvents(snapshot(), snapshot(), config), []);
});

test('salt_low fires when the salt level crosses the threshold downwards, once', () => {
  const crossing = detectSceneEvents(
    snapshot({ manual_salt_level_rem_calc: 25 }),
    snapshot({ manual_salt_level_rem_calc: 15, days_salt_remaining: 9 }),
    config,
  );
  assert.deepEqual(crossing, [
    { key: SCENE_TRIGGERS.SALT_LOW, data: { salt_level: 15, salt_days_remaining: 9 } },
  ]);
  const stillLow = detectSceneEvents(
    snapshot({ manual_salt_level_rem_calc: 15 }),
    snapshot({ manual_salt_level_rem_calc: 12 }),
    config,
  );
  assert.deepEqual(stillLow, []);
});

test('regeneration_done fires on a new regeneration date or count', () => {
  const [byDate] = detectSceneEvents(
    snapshot(),
    snapshot({ last_regen_date_time_tank_1: '2026-12-03T02:00:00' }),
    config,
  );
  assert.equal(byDate.key, SCENE_TRIGGERS.REGENERATION_DONE);
  assert.deepEqual(byDate.data, {
    last_regeneration: '2026-12-03T02:00:00',
    total_regenerations: 310,
  });
  const [byCount] = detectSceneEvents(
    snapshot(),
    snapshot({ total_regens_since_install: 311 }),
    config,
  );
  assert.equal(byCount.key, SCENE_TRIGGERS.REGENERATION_DONE);
});

test('mode_changed carries the new and the previous mode', () => {
  assert.deepEqual(detectSceneEvents(snapshot(), snapshot({ away_mode: 1 }), config), [
    { key: SCENE_TRIGGERS.MODE_CHANGED, data: { mode: 'vacation', previous_mode: 'softening' } },
  ]);
});

test('error_detected fires on a new error code, not when it clears', () => {
  assert.deepEqual(detectSceneEvents(snapshot(), snapshot({ errors: 'E3' }), config), [
    { key: SCENE_TRIGGERS.ERROR_DETECTED, data: { error: 'E3' } },
  ]);
  assert.deepEqual(detectSceneEvents(snapshot({ errors: 'E3' }), snapshot(), config), []);
});

test('connection_changed fires when the softener goes offline and back', () => {
  assert.deepEqual(detectSceneEvents(snapshot(), snapshot({}, false), config), [
    { key: SCENE_TRIGGERS.CONNECTION_CHANGED, data: { state: CONNECTION_STATES.OFFLINE } },
  ]);
  assert.deepEqual(detectSceneEvents(snapshot({}, false), snapshot(), config), [
    { key: SCENE_TRIGGERS.CONNECTION_CHANGED, data: { state: CONNECTION_STATES.ONLINE } },
  ]);
});

test('the polls publish the scene events, with the softener as device', async () => {
  const context = await start();
  await pollTwice(context, (cloud) => {
    cloud.data[SERIAL] = datapoints({ manual_salt_level_rem_calc: 10, errors: 'E7' });
  });
  const { gladys } = context;
  const device = softenerIds(gladys, SERIAL).device;
  assert.deepEqual(gladys.fake.sceneEvents, [
    {
      key: SCENE_TRIGGERS.SALT_LOW,
      data: { device, salt_level: 10, salt_days_remaining: 45 },
    },
    { key: SCENE_TRIGGERS.ERROR_DETECTED, data: { device, error: 'E7' } },
  ]);
});

test('the polls publish connection_changed from the registry', async () => {
  const context = await start();
  await pollTwice(context, (cloud) => {
    cloud.devices[0] = smartHe({ status: { connection: { online: false } } });
  });
  assert.deepEqual(
    context.gladys.fake.sceneEvents.map((event) => event.data.state),
    ['offline'],
  );
});

test('the salt threshold comes from the configuration', async () => {
  const context = await start({
    config: { email: 'me@example.com', password: 'correct horse', salt_alert_percent: 70 },
  });
  await pollTwice(context, (cloud) => {
    cloud.data[SERIAL] = datapoints({ manual_salt_level_rem_calc: 50 });
  });
  // 60 % -> 50 % crosses 70 %? No: it was already below. Nothing fired.
  assert.deepEqual(context.gladys.fake.sceneEvents, []);
});

test('every event data key is declared as a filter or a variable of its trigger', () => {
  // The core drops the undeclared keys: a variable the scene never gets.
  const samples = [
    ...detectSceneEvents(
      snapshot({ manual_salt_level_rem_calc: 30 }),
      snapshot({
        manual_salt_level_rem_calc: 10,
        total_regens_since_install: 311,
        away_mode: 1,
        errors: 'E1',
      }),
      config,
    ),
    ...detectSceneEvents(snapshot(), snapshot({}, false), config),
  ];
  assert.equal(new Set(samples.map((event) => event.key)).size, 5, 'every trigger sampled');
  for (const { key, data } of samples) {
    const declaration = declarationOf('scene_triggers', key);
    const declared = [
      ...declaration.fields.map((field) => field.key),
      ...declaration.variables.map((variable) => variable.key),
    ];
    for (const dataKey of ['device', ...Object.keys(data)]) {
      assert.ok(declared.includes(dataKey), `${key}: "${dataKey}" is not declared`);
    }
  }
});

test('the mode filters list every mode the code sends', () => {
  const options = declarationOf('scene_triggers', SCENE_TRIGGERS.MODE_CHANGED)
    .fields.find((field) => field.key === 'mode')
    .options.map((option) => option.value);
  assert.deepEqual(options.sort(), ['bypass', 'softening', 'vacation']);
});

// --- Actions -------------------------------------------------------------------

test('set_vacation_mode turns the vacation mode on and off', async () => {
  const { gladys, cloud } = await start();
  const device = softenerIds(gladys, SERIAL).device;

  const on = await gladys.fake.sceneAction('set_vacation_mode', { device, enabled: true });
  assert.deepEqual(on, { success: true, data: { outputs: { vacation_mode: true } } });
  assert.deepEqual(cloud.commands().at(-1).body.params, { active: 1 });

  const off = await gladys.fake.sceneAction('set_vacation_mode', { device, enabled: false });
  assert.deepEqual(off.data.outputs, { vacation_mode: false });
  assert.deepEqual(cloud.commands().at(-1).body.params, { active: 0 });
});

test('start_bypass is permanent without a duration, timed with one', async () => {
  const { gladys, cloud } = await start();
  const device = softenerIds(gladys, SERIAL).device;

  await gladys.fake.sceneAction('start_bypass', { device, duration_minutes: 0 });
  assert.equal(cloud.commands().at(-1).body.command, COMMANDS.BYPASS_PERMANENT);

  const timed = await gladys.fake.sceneAction('start_bypass', { device, duration_minutes: 45 });
  assert.deepEqual(timed.data.outputs, { bypass: true });
  assert.deepEqual(cloud.commands().at(-1).body.params, { active: 1, duration: 45 });
});

test('stop_bypass sends the water through the softener again', async () => {
  const { gladys, cloud } = await start();
  const device = softenerIds(gladys, SERIAL).device;
  const ack = await gladys.fake.sceneAction('stop_bypass', { device });
  assert.deepEqual(ack.data.outputs, { bypass: false });
  assert.equal(cloud.commands().at(-1).body.command, COMMANDS.BYPASS_OFF);
});

test('refresh_softener reads the softener and returns its values', async () => {
  const { gladys } = await start();
  const device = softenerIds(gladys, SERIAL).device;
  const ack = await gladys.fake.sceneAction('refresh_softener', { device });
  assert.deepEqual(ack.data.outputs, {
    salt_level: 60,
    salt_days_remaining: 45,
    soft_water_remaining: 1892.7,
    water_today: 151.4,
    mode: 'softening',
    online: true,
  });
});

test('every output an action returns is declared, and every declared output is returned', async () => {
  const { gladys } = await start();
  const device = softenerIds(gladys, SERIAL).device;
  for (const declaration of manifest.scene_actions) {
    const ack = await gladys.fake.sceneAction(declaration.key, { device, enabled: true });
    assert.equal(ack.success, true, declaration.key);
    assert.deepEqual(
      Object.keys(ack.data.outputs).sort(),
      declaration.outputs.map((output) => output.key).sort(),
      declaration.key,
    );
  }
});

test('an action never fires a scene event, even when the next poll sees the change', async () => {
  const context = await start();
  const { gladys, cloud, clock } = context;
  const [device] = gladys.fake.discoveredDevices;
  await gladys.fake.poll(device);

  await gladys.fake.sceneAction('set_vacation_mode', { device: device.external_id, enabled: true });
  cloud.data[SERIAL] = datapoints({ away_mode: 1 });
  clock.advance(300_000);
  await gladys.fake.poll(device);
  assert.deepEqual(gladys.fake.sceneEvents, [], 'a scene bound to mode_changed would loop');

  // The same change made in the Culligan app does fire it.
  cloud.data[SERIAL] = datapoints({ away_mode: 0 });
  clock.advance(300_000);
  await gladys.fake.poll(device);
  assert.deepEqual(
    gladys.fake.sceneEvents.map((event) => event.key),
    ['mode_changed'],
  );
});

test('refresh_softener does not swallow an event the next poll must fire', async () => {
  const context = await start();
  const { gladys, cloud, clock } = context;
  const [device] = gladys.fake.discoveredDevices;
  await gladys.fake.poll(device);

  cloud.data[SERIAL] = datapoints({ errors: 'E5' });
  await gladys.fake.sceneAction('refresh_softener', { device: device.external_id });
  assert.deepEqual(gladys.fake.sceneEvents, []);

  clock.advance(300_000);
  await gladys.fake.poll(device);
  assert.deepEqual(
    gladys.fake.sceneEvents.map((event) => event.key),
    ['error_detected'],
  );
});

test('an action on an unknown device fails that action only', async () => {
  const { gladys } = await start();
  const ack = await gladys.fake.sceneAction('stop_bypass', { device: 'ext:other:thing' });
  assert.equal(ack.success, false);
});
