# Culligan

Monitor and control your Culligan water softeners from Gladys Assistant: salt level, soft water left, water use, regenerations, vacation mode and bypass — through the Culligan Connect cloud.

_Suivez et pilotez vos adoucisseurs Culligan depuis Gladys Assistant._

The Culligan IoT cloud API used here is the one of the Culligan Connect app, as documented by the Home Assistant integration [rewardone/homeassistant-culligan-water-softener](https://github.com/rewardone/homeassistant-culligan-water-softener). This project is not affiliated with Culligan.

An external integration for [Gladys Assistant](https://gladysassistant.com), built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

> Status: first version, tested against an in-memory Culligan cloud. Feedback from softener owners is welcome in the [issues](https://github.com/prohand/gladys-culligan/issues).

## Install

From Gladys: **Integrations** → external integrations store → **Culligan** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

Edit in the browser: https://github.dev/prohand/gladys-culligan · Open in a codespace: https://codespaces.new/prohand/gladys-culligan

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-culligan:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
