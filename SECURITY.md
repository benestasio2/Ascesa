# Security

ASCESA reads the settings of AI agents, which can hold passwords and private names. It must only read, offline. These problems matter most:

- a password, a token or a name of yours in a file where ASCESA says there is none;
- a way to make ASCESA, or the page it writes, run something, change something or connect to something.

## How to report one

Open the [Security page of the repository](https://github.com/benestasio2/Ascesa/security) and choose "Report a vulnerability". If the button is not there, open an [issue](https://github.com/benestasio2/Ascesa/issues/new) that says only that you found a security problem, without details: the answer says how to go on.

Write the version (`npx ascesa --version`), the system and the steps. Rebuild the case with made-up names and values: never send a real report, a real `snapshot.json` or a real password.

Corrections go into the next version. Older versions are not corrected: use `npx ascesa@latest`.

## What is not a security problem

A finding that is wrong, or one that is missing: use the form "Wrong or missing result" in the [issues](https://github.com/benestasio2/Ascesa/issues/new/choose). What ASCESA cannot see by design is in [`spec/limits.md`](spec/limits.md).
