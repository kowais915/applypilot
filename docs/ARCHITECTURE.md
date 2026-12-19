# Architecture

## Folder structure

```
applypilot/
├─ package.json                  npm workspaces
├─ packages/core/                pure TS, no browser APIs, unit-tested
│  ├─ src/schema.ts              Profile, Degree, DocumentMeta, Programme, Account, Application, AiSettings, VaultData
│  ├─ src/run.ts                 RunState, RunPhase, Report, FilledField, NeedsUser (contract for M2)
│  ├─ src/grade.ts               modified Bavarian formula, truncation
│  ├─ src/dates.ts               MM/YYYY ranges, D/M/Y dropdown parts
│  ├─ src/denylist.ts            submit / payment / create-account / declaration detection (EN + DE)
│  ├─ src/ai.ts                  AiAdapter interface + provider presets
│  └─ test/core.test.ts
├─ apps/extension/               WXT (MV3)
│  ├─ wxt.config.ts              manifest: sidePanel, storage, scripting, host perms for known portals
│  ├─ entrypoints/
│  │  ├─ background.ts           M1: opens panel, active-tab info · M2: run orchestrator
│  │  └─ sidepanel/              React app
│  ├─ components/                Unlock, ThisPage, Profile, Documents, Tracker, Settings, ui
│  ├─ lib/vault/crypto.ts        PBKDF2 → AES-GCM, seal/open helpers
│  ├─ lib/vault/vault.ts         IndexedDB stores: meta, vault, blobs
│  ├─ lib/store.tsx              React context, debounced encrypted autosave, auto-lock
│  ├─ lib/portals.ts             URL → portal id
│  └─ lib/files.ts               page count (pdf-lib), helpers
│  (M2+) entrypoints/content/*   per-portal adapters + generic fallback
│  (M2+) fixtures/ + e2e/        saved HTML/mock portals + Playwright
└─ apps/web/                     Next.js landing page (Clerk + billing later)
```

The cloud backend (NestJS proxy for DeepSeek, Clerk webhooks, billing, sync) goes in a **separate private repo** so the extension can be open-sourced on its own.

## Vault

| Store | Key | Value |
|---|---|---|
| `meta` | `header` | `{ salt(16B), iterations: 600000, check: Sealed("applypilot-vault-v1") }` (plaintext KDF params) |
| `vault` | `data` | `Sealed(JSON VaultData)` with AAD `"vault"` |
| `blobs` | `<docId>` | `Sealed(file bytes)` with AAD `"blob:<docId>"` |

- Key is non-extractable and lives only in side-panel memory. It locks after 15 minutes idle or when the panel closes.
- Wrong passphrase means the `check` decrypt fails. There's no recovery; "Delete vault" is the way out.
- **M2 note:** the background run engine needs file bytes and profile values while the panel may be closed. Plan: the panel stays open during a run (it shows progress anyway) and streams the needed values/files to the content script over a port. That way the key never leaves the panel. If a background-only run is required later, wrap a per-run data key in `chrome.storage.session` (TRUSTED_CONTEXTS only).

## Schemas

See `packages/core/src/schema.ts`. Design choices:
- Every leaf is optional, so "unknown" is distinct from "empty string" (rule 6).
- Countries are free text for now; normalise to ISO-3166 in M3 when adapters need dropdown matching.
- `Degree.scaleMax` = best, `scaleMin` = worst passing. The formula works for both directions of scale.
- Documents: metadata in the vault JSON, bytes in `blobs`. `sha256` dedupes uploads; `programmeId` scopes motivation letters/supplementary forms.
- `Account` is `.strict()` so a `password` field can't sneak in.

## AI adapters

`AiAdapter.mapFields(fields, profilePaths)` receives **labels/options only**, never values. Providers:
- `applypilot_cloud`: our proxy → DeepSeek. Rate-limited per Clerk user. Cloud plan.
- BYO: `deepseek`, `openai`, `anthropic`, `openai_compatible`, `ollama`, `chrome_builtin`. The key is stored inside the encrypted vault and calls go directly from the extension to the provider.
- Rules-first: known adapters never call AI. The generic matcher calls AI only for medium/low-confidence fields.

## Decisions

- **Open-core:** extension + core public (AGPL-3.0 recommended), cloud private. Trust and community-built portal adapters are the reasons.
- **Pricing:** Free (everything local + BYO AI). Cloud $1.99/mo (DeepSeek included, drafting, sync, reminders).
- **Auth:** Clerk, later, web + extension (Clerk Chrome extension SDK).
