import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COMMANDS,
  CULLIGAN_APP_ID,
  CulliganApiError,
  CulliganAuthError,
  CulliganClient,
  isOnline,
  isReverseOsmosis,
  softenersOf,
} from '../src/culligan.js';
import { EMAIL, PASSWORD, SERIAL, createFakeCulligan, smartHe, smartRo } from './fakeCulligan.js';

function clientFor(cloud, { now = () => 0, password = PASSWORD } = {}) {
  return new CulliganClient({ email: EMAIL, password, fetch: cloud.fetch, now });
}

test('signs in with the Culligan Connect app id, then reads the registry with the token', async () => {
  const cloud = createFakeCulligan();
  const devices = await clientFor(cloud).getDevices();

  assert.equal(devices.length, 1);
  const [login, registry] = cloud.calls;
  assert.equal(login.method, 'POST');
  assert.equal(login.path, '/auth/login');
  assert.deepEqual(login.body, { email: EMAIL, password: PASSWORD, appId: CULLIGAN_APP_ID });
  assert.equal(registry.path, '/device/registry');
  assert.equal(registry.authorization, 'Bearer access-1');
});

test('signs in once for several requests', async () => {
  const cloud = createFakeCulligan();
  const client = clientFor(cloud);
  await client.getDevices();
  await client.getDeviceData(SERIAL);
  assert.equal(cloud.calls.filter((call) => call.path === '/auth/login').length, 1);
});

test('a wrong password is an authentication error', async () => {
  const cloud = createFakeCulligan();
  await assert.rejects(clientFor(cloud, { password: 'wrong' }).getDevices(), CulliganAuthError);
});

test('an unknown account is an authentication error', async () => {
  const cloud = createFakeCulligan();
  const client = new CulliganClient({ email: 'x@y.z', password: PASSWORD, fetch: cloud.fetch });
  await assert.rejects(client.getDevices(), CulliganAuthError);
});

test('missing credentials fail before any request', async () => {
  const cloud = createFakeCulligan();
  const client = new CulliganClient({ email: '', password: '', fetch: cloud.fetch });
  await assert.rejects(client.getDevices(), CulliganAuthError);
  assert.equal(cloud.calls.length, 0);
});

test('renews the token with the refresh token before it expires', async () => {
  const cloud = createFakeCulligan();
  let time = 0;
  const client = clientFor(cloud, { now: () => time });
  await client.getDevices();

  time = 55 * 60 * 1000; // 5 minutes before the 1 h expiry
  await client.getDevices();

  const refresh = cloud.calls.find((call) => call.method === 'PUT');
  assert.deepEqual(refresh.body, { refreshToken: 'refresh-1', appId: CULLIGAN_APP_ID });
  assert.equal(cloud.calls.at(-1).authorization, 'Bearer access-2');
});

test('a token revoked by the server signs in again, once', async () => {
  // A sign-in from the mobile app invalidates the previous token.
  const cloud = createFakeCulligan();
  const client = clientFor(cloud);
  await client.getDevices();
  cloud.revokeTokens();

  const devices = await client.getDevices();
  assert.equal(devices.length, 1);
  assert.equal(cloud.calls.filter((call) => call.path === '/auth/login').length, 2);
});

test('a server error is reported with its HTTP status', async () => {
  const cloud = createFakeCulligan();
  const client = clientFor(cloud);
  await client.getDevices();
  cloud.down = true;
  await assert.rejects(client.getDeviceData(SERIAL), (err) => {
    assert.ok(err instanceof CulliganApiError);
    assert.equal(err.status, 503);
    return true;
  });
});

test('reads the datapoints of a softener', async () => {
  const cloud = createFakeCulligan();
  const datapoints = await clientFor(cloud).getDeviceData(SERIAL);
  assert.equal(datapoints.capacity_remaining_tank_1, 500);
  assert.equal(cloud.calls.at(-1).path, `/device/data?serialNumber=${SERIAL}`);
});

test('commands carry the payload the Culligan app sends', async () => {
  const cloud = createFakeCulligan();
  const client = clientFor(cloud);

  await client.requestTelemetry(SERIAL);
  await client.setAwayMode(SERIAL, true);
  await client.setAwayMode(SERIAL, false);
  await client.startBypass(SERIAL);
  await client.startBypass(SERIAL, 30);
  await client.startBypass(SERIAL, 500);
  await client.stopBypass(SERIAL);

  const base = { serialNumber: SERIAL, protocolVersion: 1 };
  assert.deepEqual(
    cloud.commands().map((call) => call.body),
    [
      { ...base, command: COMMANDS.TELEMETRY },
      { ...base, command: COMMANDS.AWAY_MODE, params: { active: 1 } },
      { ...base, command: COMMANDS.AWAY_MODE, params: { active: 0 } },
      { ...base, command: COMMANDS.BYPASS_PERMANENT, params: { active: 1 } },
      { ...base, command: COMMANDS.BYPASS_TIMED, params: { active: 1, duration: 30 } },
      { ...base, command: COMMANDS.BYPASS_TIMED, params: { active: 1, duration: 90 } },
      { ...base, command: COMMANDS.BYPASS_OFF, params: { active: 1 } },
    ],
  );
});

test('a command Culligan does not accept fails', async () => {
  const cloud = createFakeCulligan();
  cloud.commandSuccess = false;
  await assert.rejects(clientFor(cloud).setAwayMode(SERIAL, true), CulliganApiError);
});

test('reverse osmosis systems are not softeners', () => {
  assert.equal(isReverseOsmosis(smartRo()), true);
  assert.equal(isReverseOsmosis({ serialNumber: 'X', name: 'Reverse Osmosis System' }), true);
  assert.equal(isReverseOsmosis(smartHe()), false);
  assert.deepEqual(
    softenersOf([smartRo(), smartHe(), { name: 'no serial' }]).map((d) => d.serialNumber),
    [SERIAL],
  );
});

test('the registry tells whether a softener is online', () => {
  assert.equal(isOnline(smartHe()), true);
  assert.equal(isOnline(smartHe({ status: { connection: { online: false } } })), false);
  assert.equal(isOnline({}), false);
});
