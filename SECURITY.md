# Security

ApplyPilot handles passport details, transcripts and portal passwords, so security reports get priority.

**Report privately:** open a [private security advisory](../../security/advisories/new) on this repository. Please don't open a public issue for vulnerabilities.

## How data is protected

- Profile, documents and portal passwords are stored only in the browser's IndexedDB, encrypted with AES-256-GCM.
- By default the key is a non-extractable WebCrypto key that never leaves the browser profile. Users can add a passphrase lock (PBKDF2-SHA256, 600k iterations).
- The free extension talks to no server. Bring-your-own AI keys are stored inside the encrypted vault and sent only to the provider the user chose.
- The extension never clicks Submit/payment/create-account controls, never answers captchas or security questions, and never ticks declarations (`packages/core/src/denylist.ts`, `fieldmap.ts`; covered by tests).
- The in-page button ignores synthetic (non-`isTrusted`) clicks, so a page can't trigger a fill.

The hosted Cloud service (AI proxy, sync, billing) lives in a separate private repository.
