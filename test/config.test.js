import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, normalizeConfig } from '../src/config.js';

test('defaults apply to an empty configuration', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('the e-mail is trimmed, the password kept as typed', () => {
  const config = normalizeConfig({ email: '  me@example.com ', password: ' p4ss ' });
  assert.equal(config.email, 'me@example.com');
  assert.equal(config.password, ' p4ss ');
});

test('numbers typed as strings are read, and kept in their range', () => {
  const config = normalizeConfig({ poll_frequency: '120', salt_alert_percent: '150' });
  assert.equal(config.poll_frequency, 120);
  assert.equal(config.salt_alert_percent, 100);
  assert.equal(normalizeConfig({ poll_frequency: 5 }).poll_frequency, 60);
  assert.equal(normalizeConfig({ poll_frequency: 'abc' }).poll_frequency, 300);
});

test('an unknown unit falls back to gallons', () => {
  assert.equal(normalizeConfig({ source_units: 'metric' }).source_units, 'metric');
  assert.equal(normalizeConfig({ source_units: 'cups' }).source_units, 'imperial');
});
