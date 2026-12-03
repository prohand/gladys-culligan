// -----------------------------------------------------------------------------
// Scene triggers (manifest `scene_triggers`).
//
// Every trigger fires on a TRANSITION between two polls of the same softener,
// never on the first poll (nothing to compare with) and never twice for the
// same change. The service adds the `device` key (the softener external_id,
// the value of the `"source": "devices"` filter) to the data below.
// -----------------------------------------------------------------------------

export const SCENE_TRIGGERS = {
  SALT_LOW: 'salt_low',
  REGENERATION_DONE: 'regeneration_done',
  MODE_CHANGED: 'mode_changed',
  ERROR_DETECTED: 'error_detected',
  CONNECTION_CHANGED: 'connection_changed',
};

export const CONNECTION_STATES = { ONLINE: 'online', OFFLINE: 'offline' };

const known = (value) => value !== null && value !== undefined;

/**
 * The scene events between two snapshots `{ readings, online }` of one
 * softener.
 *
 * @param {{ readings: object, online: boolean } | undefined} before
 * @param {{ readings: object, online: boolean }} after
 * @param {{ salt_alert_percent: number }} config
 * @returns {{ key: string, data: object }[]}
 */
export function detectSceneEvents(before, after, config) {
  if (!before) {
    return [];
  }
  const events = [];
  const was = before.readings;
  const now = after.readings;

  if (before.online !== after.online) {
    events.push({
      key: SCENE_TRIGGERS.CONNECTION_CHANGED,
      data: { state: after.online ? CONNECTION_STATES.ONLINE : CONNECTION_STATES.OFFLINE },
    });
  }

  // The salt level crossed the alert threshold downwards.
  const threshold = config.salt_alert_percent;
  if (known(was.saltLevel) && known(now.saltLevel)) {
    if (was.saltLevel >= threshold && now.saltLevel < threshold) {
      events.push({
        key: SCENE_TRIGGERS.SALT_LOW,
        data: {
          salt_level: now.saltLevel,
          salt_days_remaining: now.saltDaysRemaining ?? null,
        },
      });
    }
  }

  // A new regeneration is recorded: its date changed, or the counter moved.
  const newDate =
    known(was.lastRegeneration) &&
    known(now.lastRegeneration) &&
    was.lastRegeneration !== now.lastRegeneration;
  const newCount =
    known(was.totalRegenerations) &&
    known(now.totalRegenerations) &&
    now.totalRegenerations > was.totalRegenerations;
  if (newDate || newCount) {
    events.push({
      key: SCENE_TRIGGERS.REGENERATION_DONE,
      data: {
        last_regeneration: now.lastRegeneration ?? null,
        total_regenerations: now.totalRegenerations ?? null,
      },
    });
  }

  if (was.mode !== now.mode) {
    events.push({
      key: SCENE_TRIGGERS.MODE_CHANGED,
      data: { mode: now.mode, previous_mode: was.mode },
    });
  }

  if (known(now.error) && now.error !== was.error) {
    events.push({ key: SCENE_TRIGGERS.ERROR_DETECTED, data: { error: now.error } });
  }

  return events;
}
