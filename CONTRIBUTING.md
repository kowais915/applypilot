# Contributing

Thanks for helping applicants spend less time on forms.

## Setup

```bash
npm install
npm test            # core unit tests
npm run dev:ext     # extension with hot reload
npm run dev:web     # landing page on http://localhost:4321
```

## The most useful contribution: your university's portal

Most portals already work through the bilingual label matcher in `packages/core/src/fieldmap.ts`. If one doesn't:

1. Add the missing label (EN or DE) to the right rule in `fieldmap.ts`, or a new rule.
2. Add the label to the tests in `packages/core/test/fill.test.ts`, the way the Bamberg HISinOne labels are listed.
3. If the portal uses a custom dropdown widget, handle it in `apps/extension/lib/fill/page.ts` (see `pfSelect` for PrimeFaces).

Never commit real personal data, screenshots with personal data, or portal session URLs.

## Rules that PRs must keep

- Never click Submit, payment, or the final create-account button.
- Never answer captchas/security questions or tick declarations.
- Never invent data: no value → leave the field empty and report it.
