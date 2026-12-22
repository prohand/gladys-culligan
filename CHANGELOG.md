# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-22

- Maintenance release, no functional change.

## [1.1.0] - 2026-12-03

### Added

- First version of the Culligan integration, created from the Gladys JavaScript template.
- Culligan Connect softeners (Smart HE, Smart Modernity…) read from the Culligan IoT cloud with the account e-mail and password: one Gladys device per softener, with soft water remaining, water used today, average daily use, total water softened, flow rate, salt level, salt days remaining, days since the last regeneration, regeneration tonight, error code and last / next regeneration. Volumes are converted from US gallons to liters.
- Vacation mode and bypass switches on every softener.
- Cloud connection badge (cloud / unreachable) per softener, and a "Test the connection" button in the configuration.
- Scene triggers: salt level low (configurable threshold), regeneration done, mode changed, softener error, softener online / offline.
- Scene actions: softener vacation mode, start the bypass (permanent or 1 to 90 minutes), stop the bypass, refresh a softener.
- "Culligan softener" dashboard widget: salt gauge, soft water left, water used today, mode, connection, regenerations, error, and vacation / bypass / refresh buttons.
- Documentation in English, French, German and Spanish, and a cover image.

### Changed

- SDK `@gladysassistant/integration-sdk` checked at its latest version (0.16.1, already the template's).

### Removed

- The template's demo devices, Open-Meteo weather driver, example scene trigger, scene action and widget.

[Unreleased]: https://github.com/prohand/gladys-culligan/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/prohand/gladys-culligan/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-culligan/releases/tag/v1.1.0
