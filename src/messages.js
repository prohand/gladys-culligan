// -----------------------------------------------------------------------------
// Texts shown to the user (Configuration screen, widget, toasts), in the four
// languages of the manifest. Gladys picks the user's language, `en` otherwise.
// -----------------------------------------------------------------------------

export const MODE_LABELS = {
  softening: { en: 'Softening', fr: 'Adoucissement', de: 'Enthärtung', es: 'Descalcificación' },
  vacation: { en: 'Vacation', fr: 'Vacances', de: 'Urlaub', es: 'Vacaciones' },
  bypass: { en: 'Bypass', fr: 'Bypass', de: 'Bypass', es: 'Bypass' },
};

export const MESSAGES = {
  missingCredentials: {
    en: 'Enter the e-mail and password of your Culligan Connect account.',
    fr: 'Saisissez l’e-mail et le mot de passe de votre compte Culligan Connect.',
    de: 'Geben Sie die E-Mail und das Passwort Ihres Culligan-Connect-Kontos ein.',
    es: 'Introduzca el correo y la contraseña de su cuenta Culligan Connect.',
  },
  authFailed: {
    en: 'Culligan refused the e-mail or the password.',
    fr: 'Culligan a refusé l’e-mail ou le mot de passe.',
    de: 'Culligan hat die E-Mail oder das Passwort abgelehnt.',
    es: 'Culligan rechazó el correo o la contraseña.',
  },
  cloudUnreachable: {
    en: 'The Culligan cloud does not answer, retrying at the next refresh.',
    fr: 'Le cloud Culligan ne répond pas, nouvel essai au prochain rafraîchissement.',
    de: 'Die Culligan-Cloud antwortet nicht, neuer Versuch bei der nächsten Aktualisierung.',
    es: 'La nube de Culligan no responde, se reintentará en la próxima actualización.',
  },
  noSoftener: {
    en: 'Connected, but no softener was found on this Culligan account.',
    fr: 'Connecté, mais aucun adoucisseur n’a été trouvé sur ce compte Culligan.',
    de: 'Verbunden, aber in diesem Culligan-Konto wurde kein Enthärter gefunden.',
    es: 'Conectado, pero no se encontró ningún descalcificador en esta cuenta Culligan.',
  },
  softenersFound(names) {
    const list = names.join(', ');
    return {
      en: `Connected: ${names.length} softener(s) found (${list}).`,
      fr: `Connecté : ${names.length} adoucisseur(s) trouvé(s) (${list}).`,
      de: `Verbunden: ${names.length} Enthärter gefunden (${list}).`,
      es: `Conectado: ${names.length} descalcificador(es) encontrado(s) (${list}).`,
    };
  },
  vacationOn: {
    en: 'Vacation mode on',
    fr: 'Mode vacances activé',
    de: 'Urlaubsmodus an',
    es: 'Modo vacaciones activado',
  },
  vacationOff: {
    en: 'Vacation mode off',
    fr: 'Mode vacances désactivé',
    de: 'Urlaubsmodus aus',
    es: 'Modo vacaciones desactivado',
  },
  bypassOn: {
    en: 'Bypass started',
    fr: 'Bypass activé',
    de: 'Bypass gestartet',
    es: 'Bypass activado',
  },
  bypassOff: {
    en: 'Bypass stopped',
    fr: 'Bypass arrêté',
    de: 'Bypass beendet',
    es: 'Bypass detenido',
  },
  refreshed: {
    en: 'Softener refreshed',
    fr: 'Adoucisseur rafraîchi',
    de: 'Enthärter aktualisiert',
    es: 'Descalcificador actualizado',
  },
};
