# Culligan

Monitor and control your Culligan water softeners from Gladys: salt level, soft water left before the next regeneration, water use, vacation mode and bypass.

The integration reads the softeners of your **Culligan Connect** account (Smart HE, Smart Modernity…) through the Culligan cloud, like the mobile app. The softener has no local API: Gladys needs an Internet connection, and the softener must be connected to Wi-Fi.

## Installation

1. Set up the softener in the **Culligan Connect** mobile app first, and check that it shows its values there.
2. In Gladys, open **Integrations**, then the external integrations store.
3. Search for **Culligan** and click **Install**, then wait for the container to start.

## Configuration

Open the **Configuration** tab of the integration:

- **E-mail** and **Password**: those of your Culligan Connect account. They stay in Gladys and are only sent to Culligan.
- **Units reported by the softener**: Culligan Connect softeners report US gallons, converted to liters by the integration. Choose "Liters" only if the volumes shown in Gladys are 3.8 times too high.
- **Low salt alert (%)**: threshold of the "Salt level low" scene trigger (20 % by default).
- **Refresh interval (s)**: how often the softeners are read (5 minutes by default, one minute minimum).

Save, then click **Test the connection**: the integration lists the softeners it found. Add them from the **Discovery** tab.

## Devices

Each softener becomes a Gladys device with:

| Feature                                                     | Unit     |
| ----------------------------------------------------------- | -------- |
| Soft water remaining (before the next regeneration)         | L        |
| Water used today, average daily water use, total softened   | L        |
| Current flow rate                                           | m³/h     |
| Salt level                                                  | %        |
| Salt days remaining, days since last regeneration           | days     |
| Regeneration tonight                                        | on / off |
| **Vacation mode** (controllable)                            | on / off |
| **Bypass** (controllable: on = permanent bypass, off = end) | on / off |
| Error code, last and next regeneration                      | text     |

The badge of the device shows whether the softener is connected to the Culligan cloud ("cloud") or not ("unreachable").

## Scenes and dashboards

**Scene triggers** (each one can be filtered on a softener):

- **Salt level low**: the salt level dropped below the alert threshold. Variables: salt level, days of salt left.
- **Regeneration done**: the softener recorded a new regeneration. Variables: date, total regenerations.
- **Mode changed**: the softener switched between softening, vacation and bypass from the Culligan app or the softener itself (a change made from Gladys does not fire it). Filter on the new mode; variables: new and previous mode.
- **Softener error**: the softener reports a new error code. Variable: the code.
- **Softener online / offline**: the softener lost or regained its connection to the Culligan cloud.

The triggers fire when a value changes between two refreshes, never at startup.

**Scene actions**:

- **Softener vacation mode**: turn it on or off.
- **Start the softener bypass**: permanent (duration 0), or timed from 1 to 90 minutes — handy to water the garden with untreated water.
- **Stop the softener bypass**.
- **Refresh a softener**: reads it now and gives the salt level, days of salt left, soft water left, water used today, mode and connection to the next actions of the scene.

**Dashboard widget "Culligan softener"**: salt gauge, soft water left and water used today (live), the mode, the connection, the next and last regenerations and the error code, with buttons to start or stop the vacation mode and the bypass (with a confirmation) and to refresh. Choose the softener in the widget settings, or leave it empty to show the first one.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/prohand/gladys-culligan/issues).

This integration is not affiliated with Culligan. It uses the same cloud service as the Culligan Connect app, which Culligan may change without notice.
