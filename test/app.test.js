import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICE_TRANSPORTS } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { createApp } from '../src/app.js';
import { FEATURES, softenerIds } from '../src/devices/softener.js';
import { COMMANDS } from '../src/culligan.js';
import { MESSAGES } from '../src/messages.js';
import {
  EMAIL,
  PASSWORD,
  SERIAL,
  createFakeCulligan,
  smartHe,
  smartRo,
  startIntegration,
} from './fakeCulligan.js';

const start = (options = {}) => startIntegration({ createFakeGladys, createApp, ...options });

test('on connection, publishes the softeners of the account and reports connected', async () => {
  const cloud = createFakeCulligan({ devices: [smartHe(), smartRo()] });
  const { gladys } = await start({ cloud });

  assert.equal(gladys.fake.discoveredDevices.length, 1, 'the reverse osmosis system is skipped');
  assert.equal(gladys.fake.discoveredDevices[0].external_id, softenerIds(gladys, SERIAL).device);
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
  assert.deepEqual(gladys.fake.transports, [
    { device_external_id: softenerIds(gladys, SERIAL).device, transport: DEVICE_TRANSPORTS.CLOUD },
  ]);
});

test('without credentials, asks for them and calls nothing', async () => {
  const cloud = createFakeCulligan();
  const { gladys } = await start({ cloud, config: {} });
  assert.equal(cloud.calls.length, 0);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.deepEqual(gladys.fake.connectionStatus.message, MESSAGES.missingCredentials);
  assert.deepEqual(gladys.fake.discoveredDevices, []);
});

test('a refused password is reported, and fixing it in the configuration connects', async () => {
  const cloud = createFakeCulligan();
  const { gladys } = await start({ cloud, config: { email: EMAIL, password: 'wrong' } });
  assert.deepEqual(gladys.fake.connectionStatus.message, MESSAGES.authFailed);

  await gladys.fake.configUpdated({ email: EMAIL, password: PASSWORD });
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
  assert.equal(gladys.fake.discoveredDevices.length, 1);
});

test('the cloud being down is reported as such', async () => {
  const cloud = createFakeCulligan();
  cloud.down = true;
  const { gladys } = await start({ cloud });
  assert.deepEqual(gladys.fake.connectionStatus.message, MESSAGES.cloudUnreachable);
});

test('a scan re-reads the account', async () => {
  const { gladys, cloud } = await start();
  cloud.devices.push(smartHe({ serialNumber: 'GBX2-SECOND000000000002' }));
  await gladys.fake.scanRequest();
  assert.equal(gladys.fake.discoveredDevices.length, 2);
});

test('a poll asks for fresh telemetry, then publishes the readings in liters', async () => {
  const { gladys, cloud } = await start();
  const [device] = gladys.fake.discoveredDevices;

  assert.deepEqual(await gladys.fake.poll(device), { success: true });

  assert.ok(cloud.commands().some((call) => call.body.command === COMMANDS.TELEMETRY));
  const ids = softenerIds(gladys, SERIAL);
  assert.equal(gladys.fake.lastState(ids.feature(FEATURES.SALT_LEVEL)), 60);
  assert.equal(gladys.fake.lastState(ids.feature(FEATURES.SOFT_WATER_REMAINING)), 1892.7);
  assert.equal(gladys.fake.lastState(ids.feature(FEATURES.FLOW_RATE)), 0.568);
  assert.equal(gladys.fake.lastState(ids.feature(FEATURES.BYPASS)), 0);
  assert.ok(gladys.fake.widgetRefreshes.includes('softener'));
});

test('polls follow the refresh interval of the configuration', async () => {
  const { gladys, cloud, clock } = await start();
  const [device] = gladys.fake.discoveredDevices;
  const reads = () => cloud.calls.filter((call) => call.path.startsWith('/device/data')).length;

  await gladys.fake.poll(device);
  clock.advance(60_000);
  await gladys.fake.poll(device);
  assert.equal(reads(), 1, 'the next read is due in 300 s');
  clock.advance(240_000);
  await gladys.fake.poll(device);
  assert.equal(reads(), 2);
});

test('an offline softener is read without a telemetry request, and shown unreachable', async () => {
  const cloud = createFakeCulligan({
    devices: [smartHe({ status: { connection: { online: false } } })],
  });
  const { gladys } = await start({ cloud });
  await gladys.fake.poll(gladys.fake.discoveredDevices[0]);
  assert.equal(cloud.commands().length, 0);
  assert.equal(gladys.fake.transports.at(-1).transport, DEVICE_TRANSPORTS.UNREACHABLE);
});

test('a failed poll is acked as failed and reported', async () => {
  const { gladys, cloud } = await start();
  cloud.down = true;
  const ack = await gladys.fake.poll(gladys.fake.discoveredDevices[0]);
  assert.equal(ack.success, false);
  assert.equal(gladys.fake.connectionStatus.connected, false);

  cloud.down = false;
  await gladys.fake.poll(gladys.fake.discoveredDevices[0]);
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
});

test('the vacation mode switch sends the away mode command', async () => {
  const { gladys, cloud } = await start();
  const [device] = gladys.fake.discoveredDevices;
  const ids = softenerIds(gladys, SERIAL);
  const feature = device.features.find(
    (f) => f.external_id === ids.feature(FEATURES.VACATION_MODE),
  );

  assert.deepEqual(await gladys.fake.setValue(device, feature, 1), { success: true });
  assert.deepEqual(cloud.commands().at(-1).body.params, { active: 1 });
  assert.equal(cloud.commands().at(-1).body.command, COMMANDS.AWAY_MODE);
  assert.equal(gladys.fake.lastState(feature.external_id), 1);

  await gladys.fake.setValue(device, feature, 0);
  assert.deepEqual(cloud.commands().at(-1).body.params, { active: 0 });
});

test('the bypass switch starts a permanent bypass and stops it', async () => {
  const { gladys, cloud } = await start();
  const [device] = gladys.fake.discoveredDevices;
  const feature = device.features.find((f) => f.external_id.endsWith(`:${FEATURES.BYPASS}`));

  await gladys.fake.setValue(device, feature, 1);
  assert.equal(cloud.commands().at(-1).body.command, COMMANDS.BYPASS_PERMANENT);
  await gladys.fake.setValue(device, feature, 0);
  assert.equal(cloud.commands().at(-1).body.command, COMMANDS.BYPASS_OFF);
  assert.equal(gladys.fake.lastState(feature.external_id), 0);
});

test('a read-only feature refuses commands', async () => {
  const { gladys } = await start();
  const [device] = gladys.fake.discoveredDevices;
  const feature = device.features.find((f) => f.external_id.endsWith(`:${FEATURES.SALT_LEVEL}`));
  const ack = await gladys.fake.setValue(device, feature, 1);
  assert.equal(ack.success, false);
});

test('the test button lists the softeners found', async () => {
  const { gladys } = await start();
  const ack = await gladys.fake.action('test_connection', {});
  assert.equal(ack.success, true);
  assert.deepEqual(ack.data.message, MESSAGES.softenersFound(['Culligan Smart HE ZRMU']));
});

test('the test button explains a refused password', async () => {
  const { gladys } = await start({ config: { email: EMAIL, password: 'wrong' } });
  const ack = await gladys.fake.action('test_connection', {});
  assert.deepEqual(ack.data.message, MESSAGES.authFailed);
});

test('the test button says when the account has no softener', async () => {
  const { gladys } = await start({ cloud: createFakeCulligan({ devices: [smartRo()] }) });
  const ack = await gladys.fake.action('test_connection', {});
  assert.deepEqual(ack.data.message, MESSAGES.noSoftener);
});

test('the password and the tokens never reach the logs', async (t) => {
  const lines = [];
  for (const method of ['log', 'info', 'warn', 'error', 'debug']) {
    t.mock.method(console, method, (...args) => lines.push(args.join(' ')));
  }
  const write = (chunk) => {
    lines.push(String(chunk));
    return true;
  };
  t.mock.method(process.stdout, 'write', write);
  t.mock.method(process.stderr, 'write', write);

  const { gladys, cloud } = await start({ config: { email: EMAIL, password: 'wrong' } });
  await gladys.fake.configUpdated({ email: EMAIL, password: PASSWORD });
  await gladys.fake.poll(gladys.fake.discoveredDevices[0]);
  cloud.down = true;
  await gladys.fake.poll(gladys.fake.discoveredDevices[0]);
  t.mock.restoreAll();

  const output = lines.join('\n');
  assert.ok(!output.includes(PASSWORD), 'the password is never logged');
  assert.ok(!output.includes('access-'), 'the access tokens are never logged');
});

test('a softener removed from the Culligan account is shown unreachable, not an error', async () => {
  const { gladys, cloud, clock } = await start();
  const [device] = gladys.fake.discoveredDevices;
  cloud.devices.length = 0;
  clock.advance(60_000); // past the registry cache
  const ack = await gladys.fake.poll(device);
  assert.equal(ack.success, true);
  assert.equal(gladys.fake.transports.at(-1).transport, DEVICE_TRANSPORTS.UNREACHABLE);
  assert.ok(!cloud.calls.some((call) => call.path.startsWith('/device/data')));
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
});
