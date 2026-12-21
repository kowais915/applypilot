# ApplyPilot

[![CI](https://github.com/kowais915/applypilot/actions/workflows/ci.yml/badge.svg)](https://github.com/kowais915/applypilot/actions/workflows/ci.yml) · License: AGPL-3.0

A Chrome extension that fills German university registrations and applications (uni-assist, HISinOne, CAMPUSonline, plus any other portal) from one encrypted profile. It **stops before Submit** and shows a report.

```
apps/extension   Chrome MV3 extension (WXT + React + Tailwind): side panel, vault, adapters
apps/web         Landing page (Next.js + Tailwind)
packages/core    Shared schemas (zod), grade conversion, date parsing, submit/declaration denylist, AI adapter contract
docs/            Architecture, decisions, milestones
```

## Quick start

```bash
npm install
npm test                 # core unit tests
npm run dev:ext          # WXT dev mode, opens Chrome with the extension loaded
npm run build:ext        # → apps/extension/.output/chrome-mv3 (Load unpacked)
npm run dev:web          # landing page on http://localhost:4321
```

Load manually: `chrome://extensions` → Developer mode → **Load unpacked** → `apps/extension/.output/chrome-mv3`. Click the toolbar icon to open the side panel.

## Hard rules (enforced in code, tested)

1. Never clicks Submit / Absenden / payment / "Choose payment option" (`packages/core/src/denylist.ts`).
2. Never ticks declarations, terms or privacy consents.
3. Never solves captchas/security questions or enters verification codes. Portal passwords: generated to the portal's rules, stored only in the encrypted vault, tagged `new-password` so Chrome offers to save them to the user's Google account; the user can type their own instead.
4. Never clicks the final "Create account / Registrieren".
5. All data local: IndexedDB, AES-256-GCM, with a non-extractable key generated on the device.
6. Never invents data. Missing → empty + ⚠️.
7. Never blocks on questions mid-run; only hard blockers pause.

## Status

- [x] **M1**: MV3 scaffold, side panel, encrypted vault, profile / documents / tracker / AI settings UI
- [x] Setup from PDFs (welcome tab), device-key vault, auto-fill on HISinOne/uni-assist with one-click undo, learning from user edits, generated passwords
- [ ] M2: run engine, report, screenshots (against fixtures)
- [ ] M3: uni-assist adapter
- [ ] M4: HISinOne adapter
- [ ] M5: generic heuristic + learned adapters
- [ ] M6: AI: ApplyPilot Cloud (DeepSeek via private NestJS proxy, rate-limited) + BYO providers

## Plans

| | Free | Cloud ($1.99/mo) |
|---|---|---|
| Autofill, uploads, report, tracker | ✓ | ✓ |
| Add programmes from DAAD International Programmes (deadline, fees, NC) | ✓ | ✓ |
| English help under German labels (glossary + Chrome on-device translator) | ✓ | ✓ |
| Encrypted local vault | ✓ | ✓ |
| Bring your own AI key (DeepSeek, OpenAI, Anthropic, OpenAI-compatible, Ollama, Chrome AI) | ✓ | ✓ |
| DeepSeek AI included (rate-limited) | | ✓ |
| Letter drafting, E2E-encrypted sync, email reminders | | ✓ |

Auth (Clerk) and billing come later and live in the private `server/` repo.

## Install the extension (beta)

1. Download `applypilot-chrome.zip` from the [latest release](https://github.com/kowais915/applypilot/releases/latest) and unzip it.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, choose the folder.
3. Click the ApplyPilot icon: setup starts in the side panel.

## Releasing

`git tag v0.2.0 && git push --tags` builds the extension and publishes `applypilot-chrome.zip` on a GitHub release.

## License

AGPL-3.0 for this repository (extension, core, website). The hosted Cloud service is a separate private repository. "ApplyPilot" and the logo are not covered by the code license.
