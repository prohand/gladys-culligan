import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { createApp } from '../src/app.js';
import { COMMANDS } from '../src/culligan.js';
import { softenerIds } from '../src/devices/softener.js';
import { MESSAGES } from '../src/messages.js';
import { SOFTENER_WIDGET, WIDGET_ACTIONS } from '../src/widgets.js';
import { SERIAL, createFakeCulligan, datapoints, startIntegration } from './fakeCulligan.js';

const start = (options = {}) => startIntegration({ createFakeGladys, createApp, ...options });

async function content(gladys, settings = {}, language = 'fr') {
  const ack = await gladys.fake.widgetGet(SOFTENER_WIDGET, { settings, language });
  assert.equal(ack.success, true);
  return ack.data.content;
}

const buttons = (widget) => widget.components.filter((component) => component.type === 'button');
const status = (widget) => widget.components.find((component) => component.type === 'status');

test('the content fits the widget vocabulary and budget', async () => {
  const { gladys } = await start();
  await gladys.fake.poll(gladys.fake.discoveredDevices[0]);
  const widget = await content(gladys);
  assert.deepEqual(validateWidgetContent(widget), []);
});

test('the live tiles reference features the integration publishes', async () => {
  const { gladys } = await start();
  const published = gladys.fake.discoveredDevices.flatMap((device) =>
    device.features.map((feature) => feature.external_id),
  );
  const widget = await content(gladys);
  const bound = widget.components.filter((component) => component.device_feature);
  assert.equal(bound.length, 3);
  for (const component of bound) {
    assert.ok(published.includes(component.device_feature), component.device_feature);
  }
});

test('the status list shows the mode, the connection, the regenerations and the error', async () => {
  const cloud = createFakeCulligan();
  cloud.data[SERIAL] = datapoints({ away_mode: 1, errors: 'E2' });
  const { gladys } = await start({ cloud });
  await gladys.fake.poll(gladys.fake.discoveredDevices[0]);

  const items = status(await content(gladys)).items;
  assert.equal(items[0].value.fr, 'Vacances');
  assert.equal(items[1].value.fr, 'En ligne');
  assert.equal(items[2].value, '2026-12-05T02:00:00');
  assert.equal(items[3].value, '2026-12-01T02:00:00');
  assert.equal(items[4].value, 'E2');
  assert.equal(items[4].color, 'danger');
});

test('every text of the content is in the four languages', async () => {
  const { gladys } = await start();
  await gladys.fake.poll(gladys.fake.discoveredDevices[0]);
  const widget = await content(gladys);
  const texts = [
    ...widget.components.map((component) => component.label).filter(Boolean),
    ...status(widget).items.flatMap((item) => [item.label, item.value]),
  ].filter((text) => typeof text === 'object');
  for (const text of texts) {
    assert.deepEqual(Object.keys(text).sort(), ['de', 'en', 'es', 'fr'], JSON.stringify(text));
  }
});

test('without a softener, the widget explains what to do', async () => {
  const { gladys } = await start({ config: {} });
  const widget = await content(gladys);
  assert.equal(widget.components.length, 1);
  assert.equal(widget.components[0].type, 'text');
  assert.deepEqual(validateWidgetContent(widget), []);
});

test('the widget shows the softener picked in its settings', async () => {
  const cloud = createFakeCulligan();
  const { gladys } = await start({ cloud });
  const other = softenerIds(gladys, 'GBX2-PICKED00000000000003');
  const widget = await content(gladys, { device: other.device });
  assert.ok(widget.components[0].device_feature.startsWith(`${other.device}:`));
});

test('the vacation button toggles the vacation mode', async () => {
  const { gladys, cloud } = await start();
  await gladys.fake.poll(gladys.fake.discoveredDevices[0]);
  const [vacation] = buttons(await content(gladys));
  assert.equal(vacation.action.key, WIDGET_ACTIONS.VACATION);

  const ack = await gladys.fake.widgetAction(
    SOFTENER_WIDGET,
    vacation.action.key,
    vacation.action.params,
    { settings: {} },
  );
  assert.equal(ack.success, true);
  assert.deepEqual(ack.data.message, MESSAGES.vacationOn);
  assert.deepEqual(cloud.commands().at(-1).body.params, { active: 1 });

  // The next content offers to stop it.
  const [next] = buttons(await content(gladys, {}, 'en'));
  assert.equal(next.label.en, 'Stop vacation');
  assert.equal(next.action.params.enabled, false);
});

test('the bypass button asks first, then starts a permanent bypass', async () => {
  const { gladys, cloud } = await start();
  await gladys.fake.poll(gladys.fake.discoveredDevices[0]);
  const bypass = buttons(await content(gladys))[1];
  assert.equal(bypass.action.confirm, true, 'hard water reaches the taps: confirm');

  await gladys.fake.widgetAction(SOFTENER_WIDGET, bypass.action.key, bypass.action.params, {
    settings: {},
  });
  assert.equal(cloud.commands().at(-1).body.command, COMMANDS.BYPASS_PERMANENT);

  const stop = buttons(await content(gladys))[1];
  assert.equal(stop.action.confirm, undefined);
  await gladys.fake.widgetAction(SOFTENER_WIDGET, stop.action.key, stop.action.params, {
    settings: {},
  });
  assert.equal(cloud.commands().at(-1).body.command, COMMANDS.BYPASS_OFF);
});

test('the refresh button reads the softener', async () => {
  const { gladys, cloud } = await start();
  const refresh = buttons(await content(gladys))[2];
  const ack = await gladys.fake.widgetAction(
    SOFTENER_WIDGET,
    refresh.action.key,
    refresh.action.params,
    { settings: {} },
  );
  assert.deepEqual(ack.data.message, MESSAGES.refreshed);
  assert.ok(cloud.calls.some((call) => call.path.startsWith('/device/data')));
});

test('an unknown widget action fails, so the user sees the error', async () => {
  const { gladys } = await start();
  const ack = await gladys.fake.widgetAction(
    SOFTENER_WIDGET,
    'explode',
    { device: softenerIds(gladys, SERIAL).device },
    { settings: {} },
  );
  assert.equal(ack.success, false);
});
