// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`): the essentials of one softener.
//
//   - live tiles bound to the device features (salt level, soft water left,
//     water used today): they follow the published states with no reload;
//   - a status list computed from the last poll (mode, connection, next and
//     last regenerations, error);
//   - shortcuts: vacation mode, bypass, refresh.
//
// `get` is registered with `gladys.onWidgetGet`, `action` with
// `gladys.onWidgetAction` (src/app.js). Button `params` are declared here and
// sent back as-is: the handler never receives user input.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { requireSerial } from './devices/index.js';
import { FEATURES, serialFromExternalId, softenerIds } from './devices/softener.js';
import { MESSAGES, MODE_LABELS } from './messages.js';
import { MODES } from './softener.js';

const logger = createLogger({ name: 'widgets' });

// Widget key, as declared in the manifest `widgets` field (forever).
export const SOFTENER_WIDGET = 'softener';

export const WIDGET_ACTIONS = {
  VACATION: 'vacation',
  BYPASS: 'bypass',
  REFRESH: 'refresh',
};

const MODE_COLORS = {
  [MODES.SOFTENING]: WIDGET_COLORS.SUCCESS,
  [MODES.VACATION]: WIDGET_COLORS.INFO,
  [MODES.BYPASS]: WIDGET_COLORS.WARNING,
};

const L = {
  saltLevel: { en: 'Salt', fr: 'Sel', de: 'Salz', es: 'Sal' },
  softWater: {
    en: 'Soft water left',
    fr: 'Eau douce restante',
    de: 'Weichwasser übrig',
    es: 'Agua blanda restante',
  },
  waterToday: { en: 'Water today', fr: 'Eau aujourd’hui', de: 'Wasser heute', es: 'Agua hoy' },
  mode: { en: 'Mode', fr: 'Mode', de: 'Modus', es: 'Modo' },
  connection: { en: 'Connection', fr: 'Connexion', de: 'Verbindung', es: 'Conexión' },
  online: { en: 'Online', fr: 'En ligne', de: 'Online', es: 'En línea' },
  offline: { en: 'Offline', fr: 'Hors ligne', de: 'Offline', es: 'Sin conexión' },
  nextRegeneration: {
    en: 'Next regeneration',
    fr: 'Prochaine régénération',
    de: 'Nächste Regeneration',
    es: 'Próxima regeneración',
  },
  lastRegeneration: {
    en: 'Last regeneration',
    fr: 'Dernière régénération',
    de: 'Letzte Regeneration',
    es: 'Última regeneración',
  },
  error: { en: 'Error', fr: 'Erreur', de: 'Fehler', es: 'Error' },
  noError: { en: 'None', fr: 'Aucune', de: 'Keiner', es: 'Ninguno' },
  unknown: { en: 'Unknown', fr: 'Inconnu', de: 'Unbekannt', es: 'Desconocido' },
  startVacation: {
    en: 'Start vacation',
    fr: 'Activer vacances',
    de: 'Urlaub starten',
    es: 'Activar vacaciones',
  },
  stopVacation: {
    en: 'Stop vacation',
    fr: 'Arrêter vacances',
    de: 'Urlaub beenden',
    es: 'Parar vacaciones',
  },
  startBypass: {
    en: 'Start bypass',
    fr: 'Activer le bypass',
    de: 'Bypass starten',
    es: 'Activar bypass',
  },
  stopBypass: {
    en: 'Stop bypass',
    fr: 'Arrêter le bypass',
    de: 'Bypass beenden',
    es: 'Parar bypass',
  },
  refresh: { en: 'Refresh', fr: 'Rafraîchir', de: 'Aktualisieren', es: 'Actualizar' },
  waiting: {
    en: 'No Culligan softener yet: check the integration configuration, then add the softener from the Discovery tab.',
    fr: 'Pas encore d’adoucisseur Culligan : vérifiez la configuration de l’intégration, puis ajoutez l’adoucisseur depuis l’onglet Découverte.',
    de: 'Noch kein Culligan-Enthärter: Prüfen Sie die Konfiguration der Integration und fügen Sie den Enthärter im Tab Erkennung hinzu.',
    es: 'Aún no hay descalcificador Culligan: revise la configuración de la integración y añada el descalcificador desde la pestaña Descubrimiento.',
  },
};

/**
 * The softener a widget instance shows: the one picked in its settings, or
 * the first softener of the account.
 */
function pickSerial(gladys, service, settings) {
  const chosen = serialFromExternalId(gladys, settings?.device);
  if (chosen) {
    return chosen;
  }
  const known = service.knownSofteners()[0]?.serialNumber;
  if (known) {
    return known;
  }
  for (const device of gladys.devices ?? []) {
    const serial = serialFromExternalId(gladys, device.external_id);
    if (serial) {
      return serial;
    }
  }
  return null;
}

function statusItems(snapshot, online) {
  const readings = snapshot?.readings;
  const mode = readings?.mode;
  const items = [
    {
      label: L.mode,
      icon: 'droplet',
      value: MODE_LABELS[mode] ?? L.unknown,
      color: MODE_COLORS[mode] ?? WIDGET_COLORS.NEUTRAL,
    },
    {
      label: L.connection,
      icon: online ? 'wifi' : 'wifi-off',
      value: online === null ? L.unknown : online ? L.online : L.offline,
      color:
        online === null
          ? WIDGET_COLORS.NEUTRAL
          : online
            ? WIDGET_COLORS.SUCCESS
            : WIDGET_COLORS.DANGER,
    },
    {
      label: L.nextRegeneration,
      icon: 'calendar',
      value: readings?.nextRegeneration ?? '-',
      color: readings?.regenerationTonight ? WIDGET_COLORS.INFO : WIDGET_COLORS.NEUTRAL,
    },
    {
      label: L.lastRegeneration,
      icon: 'refresh-cw',
      value: readings?.lastRegeneration ?? '-',
      color: WIDGET_COLORS.NEUTRAL,
    },
    {
      label: L.error,
      icon: 'alert-triangle',
      value: readings?.error ?? L.noError,
      color: readings?.error ? WIDGET_COLORS.DANGER : WIDGET_COLORS.SUCCESS,
    },
  ];
  return items;
}

export const WIDGETS = {
  [SOFTENER_WIDGET]: {
    async get(gladys, { settings, service }) {
      logger.debug(`onWidgetGet <- ${SOFTENER_WIDGET}`);
      const serial = pickSerial(gladys, service, settings);
      if (!serial) {
        return { ttl_seconds: 300, components: [{ type: 'text', text: L.waiting }] };
      }
      const ids = softenerIds(gladys, serial);
      const snapshot = service.latest(serial);
      const online = snapshot?.online ?? service.isOnline(serial);
      const vacation = snapshot?.readings?.vacation ?? false;
      const bypass = snapshot?.readings?.bypass ?? false;
      return {
        // The computed rows change with the polls, which nudge the widget
        // (see refreshWidgets): the TTL is only a safety net.
        ttl_seconds: 300,
        components: [
          {
            type: 'gauge',
            label: L.saltLevel,
            device_feature: ids.feature(FEATURES.SALT_LEVEL),
          },
          {
            type: 'value',
            label: L.softWater,
            icon: 'droplet',
            device_feature: ids.feature(FEATURES.SOFT_WATER_REMAINING),
          },
          {
            type: 'value',
            label: L.waterToday,
            icon: 'bar-chart-2',
            device_feature: ids.feature(FEATURES.WATER_TODAY),
          },
          { type: 'status', items: statusItems(snapshot, online) },
          {
            type: 'button',
            label: vacation ? L.stopVacation : L.startVacation,
            icon: 'sun',
            style: 'secondary',
            action: {
              key: WIDGET_ACTIONS.VACATION,
              params: { device: ids.device, enabled: !vacation },
            },
          },
          {
            type: 'button',
            label: bypass ? L.stopBypass : L.startBypass,
            icon: 'shuffle',
            style: bypass ? 'primary' : 'danger',
            action: {
              key: WIDGET_ACTIONS.BYPASS,
              params: { device: ids.device, enabled: !bypass },
              // Hard water reaches the taps while in bypass: ask first.
              ...(bypass ? {} : { confirm: true }),
            },
          },
          {
            type: 'button',
            label: L.refresh,
            icon: 'refresh-cw',
            style: 'secondary',
            action: { key: WIDGET_ACTIONS.REFRESH, params: { device: ids.device } },
          },
        ],
      };
    },

    async action(gladys, { actionKey, params, service }) {
      logger.info(`onWidgetAction <- ${SOFTENER_WIDGET}.${actionKey}`);
      const serial = requireSerial(gladys, params?.device);
      if (actionKey === WIDGET_ACTIONS.VACATION) {
        await service.setVacationMode(serial, params.enabled === true);
        return params.enabled === true ? MESSAGES.vacationOn : MESSAGES.vacationOff;
      }
      if (actionKey === WIDGET_ACTIONS.BYPASS) {
        if (params.enabled === true) {
          await service.startBypass(serial);
          return MESSAGES.bypassOn;
        }
        await service.stopBypass(serial);
        return MESSAGES.bypassOff;
      }
      if (actionKey === WIDGET_ACTIONS.REFRESH) {
        await service.refresh(serial, { emitEvents: false });
        return MESSAGES.refreshed;
      }
      // Throwing acks the action as failed: the message reaches the user.
      throw new Error(`Unknown widget action: ${actionKey}`);
    },
  },
};

/**
 * Freshness nudge: the computed rows changed (a poll, a new configuration).
 * Rate-limited core-side, dropped while disconnected.
 */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
