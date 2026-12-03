# Culligan

Überwachen und steuern Sie Ihre Culligan-Wasserenthärter in Gladys: Salzstand, verbleibendes Weichwasser bis zur nächsten Regeneration, Wasserverbrauch, Urlaubsmodus und Bypass.

Die Integration liest die Enthärter Ihres **Culligan-Connect**-Kontos (Smart HE, Smart Modernity…) über die Culligan-Cloud, wie die mobile App. Der Enthärter hat keine lokale API: Gladys braucht eine Internetverbindung, und der Enthärter muss mit dem WLAN verbunden sein.

## Installation

1. Richten Sie den Enthärter zuerst in der mobilen App **Culligan Connect** ein und prüfen Sie, dass er dort seine Werte anzeigt.
2. Öffnen Sie in Gladys **Integrationen** und dann den Store der externen Integrationen.
3. Suchen Sie **Culligan**, klicken Sie auf **Installieren** und warten Sie, bis der Container gestartet ist.

## Konfiguration

Öffnen Sie den Tab **Konfiguration** der Integration:

- **E-Mail** und **Passwort**: die Ihres Culligan-Connect-Kontos. Sie bleiben in Gladys und werden nur an Culligan gesendet.
- **Einheiten des Enthärters**: Culligan-Connect-Enthärter melden US-Gallonen, die die Integration in Liter umrechnet. Wählen Sie „Liter“ nur, wenn die Volumen in Gladys 3,8-mal zu hoch sind.
- **Salzwarnung (%)**: Schwelle des Szenenauslösers „Salzstand niedrig“ (standardmäßig 20 %).
- **Aktualisierungsintervall (s)**: wie oft die Enthärter gelesen werden (standardmäßig 5 Minuten, mindestens eine Minute).

Speichern Sie und klicken Sie dann auf **Verbindung testen**: Die Integration listet die gefundenen Enthärter auf. Fügen Sie sie im Tab **Erkennung** hinzu.

## Geräte

Jeder Enthärter wird zu einem Gladys-Gerät mit:

| Funktion                                                    | Einheit  |
| ----------------------------------------------------------- | -------- |
| Verbleibendes Weichwasser (bis zur nächsten Regeneration)   | L        |
| Wasser heute, durchschnittlicher Tagesverbrauch, gesamt     | L        |
| Aktueller Durchfluss                                        | m³/h     |
| Salzstand                                                   | %        |
| Verbleibende Salztage, Tage seit der letzten Regeneration   | Tage     |
| Regeneration heute Nacht                                    | an / aus |
| **Urlaubsmodus** (steuerbar)                                | an / aus |
| **Bypass** (steuerbar: an = dauerhafter Bypass, aus = Ende) | an / aus |
| Fehlercode, letzte und nächste Regeneration                 | Text     |

Das Badge des Geräts zeigt, ob der Enthärter mit der Culligan-Cloud verbunden ist („cloud“) oder nicht („unreachable“).

## Szenen und Dashboards

**Szenenauslöser** (jeder kann auf einen Enthärter gefiltert werden):

- **Salzstand niedrig**: Der Salzstand ist unter die Warnschwelle gefallen. Variablen: Salzstand, verbleibende Salztage.
- **Regeneration durchgeführt**: Der Enthärter hat eine neue Regeneration erfasst. Variablen: Datum, Regenerationen gesamt.
- **Modus geändert**: Der Enthärter wechselte über die Culligan-App oder am Gerät zwischen Enthärtung, Urlaub und Bypass (eine Änderung aus Gladys löst ihn nicht aus). Filter auf den neuen Modus; Variablen: neuer und vorheriger Modus.
- **Enthärter-Fehler**: Der Enthärter meldet einen neuen Fehlercode. Variable: der Code.
- **Enthärter online / offline**: Der Enthärter hat seine Verbindung zur Culligan-Cloud verloren oder wiedererlangt.

Die Auslöser werden ausgelöst, wenn sich ein Wert zwischen zwei Aktualisierungen ändert, nie beim Start.

**Szenenaktionen**:

- **Urlaubsmodus des Enthärters**: ein- oder ausschalten.
- **Bypass des Enthärters starten**: dauerhaft (Dauer 0) oder für 1 bis 90 Minuten — praktisch, um den Garten mit unbehandeltem Wasser zu bewässern.
- **Bypass des Enthärters beenden**.
- **Enthärter aktualisieren**: liest ihn sofort und gibt Salzstand, verbleibende Salztage, Weichwasser, Wasser heute, Modus und Verbindung an die nächsten Aktionen der Szene weiter.

**Dashboard-Widget „Culligan-Enthärter“**: Salzanzeige, verbleibendes Weichwasser und Wasser heute (live), Modus, Verbindung, nächste und letzte Regeneration und Fehlercode, mit Schaltflächen zum Starten oder Beenden des Urlaubsmodus und des Bypasses (mit Bestätigung) und zum Aktualisieren. Wählen Sie den Enthärter in den Widget-Einstellungen oder lassen Sie das Feld leer, um den ersten anzuzeigen.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Forum der Gladys-Community](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/prohand/gladys-culligan/issues).

Diese Integration ist nicht mit Culligan verbunden. Sie nutzt denselben Cloud-Dienst wie die App Culligan Connect, den Culligan ohne Vorankündigung ändern kann.
