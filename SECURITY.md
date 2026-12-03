# Security policy

## Supported versions

Only the latest release of the Culligan integration receives security fixes. Update
the integration from Gladys before reporting a problem.

## Reporting a vulnerability

Please do **not** report a security problem in a public issue, pull request or
forum post.

Report it privately through GitHub: open the [Security tab](https://github.com/prohand/gladys-culligan/security)
of this repository, then **Report a vulnerability**.

Include, when you can:

- the version of the integration and of Gladys;
- what an attacker can do, and the steps to reproduce it;
- the log lines that help (remove tokens, passwords and addresses first).

The fix ships as a new version of the integration, and the advisory is published
once users can update.

## How the integration handles your Culligan account

- The e-mail and password of your Culligan Connect account are stored by Gladys
  in the integration configuration, and sent only to the Culligan IoT cloud
  (`uniapi.culliganiot.com`), over HTTPS.
- The access and refresh tokens Culligan returns stay in memory: nothing is
  written to disk, and neither the password nor the tokens are ever logged.

## Scope

In scope: the code of this repository and the Docker image it publishes.

Out of scope: Gladys Assistant itself (report to
[GladysAssistant/Gladys](https://github.com/GladysAssistant/Gladys/security)) and
the Culligan cloud services, apps and softeners (report to Culligan).
