# Publishing ApplyPilot on the Chrome Web Store

Everything to paste is below, in the order the dashboard asks for it. Images are in `brand/store/`.

## 0. Before you start

- A Google account for publishing. Its email is permanent and shown to users; a separate one (e.g. `applypilot.dev@gmail.com`) is a good idea.
- A card for the one-time $5 developer fee.
- `applypilot-chrome.zip` (from the GitHub release, or `npm run zip:ext` → `apps/extension/.output/applypilot-0.3.3-chrome.zip`).
- Privacy policy live at https://applypilot.owaisbuilds.com/privacy (push the updated page first, see step 7).

## 1. Register

1. Open https://chrome.google.com/webstore/devconsole and sign in with the publishing account.
2. Accept the developer agreement and pay the $5 fee.
3. **Account** tab: set the publisher name to `ApplyPilot`, add a contact email, and verify it (Google sends a link). You can't publish until the email is verified.

## 2. Upload

1. **Items → New item** → choose `applypilot-chrome.zip` → Upload.

## 3. Store listing tab

**Description** (paste as is):

```
ApplyPilot fills German university applications for you, and stops right before Submit so you stay in control.

Applying to master's programmes in Germany means typing the same forty fields into uni-assist and a different university portal every time, in two languages, with a different grade scale on each. ApplyPilot does that part.

HOW IT WORKS
• Drop in your CV, transcripts and language certificate. ApplyPilot reads your name, date of birth, nationality, address, grades and test scores from them, and asks only for what's missing. Documents you add later fill in what's still empty.
• Open your university's application page. On uni-assist and HISinOne portals the form fills itself as soon as it opens. On other portals, press "Fill this page".
• Check the report: what was filled, what still needs you. One click on Undo puts everything back.

WHAT IT DOES FOR YOU
• Fills personal details, addresses, education and contact fields, including tricky country and gender dropdowns in English and German.
• Converts your grade to the German scale (modified Bavarian formula).
• Creates a strong password when you register on a portal, keeps it encrypted, and lets Chrome offer to save it to your Google account.
• Learns: when you fill a field it couldn't, it remembers the answer for next time.
• Finds programmes with you: on DAAD's International Programmes database, press "Add to ApplyPilot" on any programme to save its deadline, fees, requirements and whether it has an NC (limited places). Programmes without an NC are listed first.
• Explains German forms: a short English line under German field names, from a built-in glossary or Chrome's on-device translator.
• Tracks your applications, portal accounts and deadlines.
• Optional AI, only when you click: matches fields it doesn't recognise (the AI sees field names, never your answers) and drafts long answers like motivation letters from details you choose, for you to edit. Use ApplyPilot Cloud or your own key (DeepSeek, OpenAI, Anthropic, OpenAI-compatible, Ollama, or Chrome's built-in AI).

WHAT IT NEVER DOES
• Never presses Submit, Register or any payment button.
• Never answers security questions or captchas.
• Never ticks declarations or consent boxes.
• Never makes up data. If your profile doesn't have a value, the field stays empty.

YOUR DATA STAYS WITH YOU
Your profile, documents and passwords are encrypted (AES-256) and stored only in your browser. The free version has no server, no analytics and no tracking. ApplyPilot is open source: https://github.com/kowais915/applypilot

ApplyPilot is independent and not affiliated with uni-assist, HIS eG or any university.
```

- **Category:** Productivity (Tools)
- **Language:** English
- **Store icon:** `brand/mark-128.png` (128×128)
- **Screenshots** (1280×800, in this order): `screenshot-1-autofill.png`, `screenshot-2-setup.png`, `screenshot-3-yours.png`
- **Small promo tile:** `promo-small-440x280.png`
- **Official URL:** leave empty (needs a verified domain)
- **Homepage URL:** https://applypilot.owaisbuilds.com
- **Support URL:** https://github.com/kowais915/applypilot/issues

## 4. Privacy tab

**Single purpose:**

```
ApplyPilot fills university application and registration forms from the user's own profile and documents, and stops before the final submit so the user reviews and submits themselves.
```

**Permission justifications:**

| Permission | Justification to paste |
|---|---|
| `storage` | Saves the user's settings and whether setup has been completed. |
| `unlimitedStorage` | The user's documents (CV, transcripts, certificates) are stored encrypted on their device and can exceed the default storage quota. |
| `sidePanel` | ApplyPilot's interface (setup, profile, documents, fill report) lives in Chrome's side panel next to the application form. |
| `activeTab` | When the user presses "Fill this page" on a portal ApplyPilot doesn't know yet, it fills the form in the current tab only. |
| `scripting` | Injects the form-filling script into the application page the user is on, when the user asks it to fill that page. |
| `tabs` | Reads the current tab's address to show which application portal is open and to match the fill report to that page. |
| Host permission `https://*/qisserver/*` | HISinOne, the application system most German universities use, always runs under the path /qisserver/ on each university's own domain. This lets ApplyPilot fill those application forms automatically. It runs on no other pages. |
| Host permission `https://my.uni-assist.de/*`, `https://mya-backend.uni-assist.de/*` | uni-assist is the central application service for international applicants to German universities; ApplyPilot fills its forms. |
| Content script on `https://www2.daad.de/deutschland/studienangebote/international-programmes/*` | Adds an "Add to ApplyPilot" button to programmes in DAAD's public database of international degree programmes. When the user presses it, ApplyPilot reads that programme's public DAAD page (deadline, fees, requirements, whether admission is restricted) and saves it to the user's local tracker. Nothing is sent anywhere else. |
| Host permission `https://app.applypilot.owaisbuilds.com/*` | ApplyPilot's own server for the optional Cloud plan: checks the user's subscription and, when the user asks for AI help, forwards that request. Used only after the user connects a Cloud account. |
| Optional host permissions `https://*/*`, `http://*/*` | Requested one site at a time, only when the user presses "Fill this page" on a university portal that isn't HISinOne or uni-assist. Never granted without the user's click. |

**Remote code:** No, I am not using remote code. (Everything, including the PDF reader, is bundled in the package.)

**Data usage:** tick these:

- [x] Personally identifiable information (name, address, email, date of birth: used to fill forms)
- [x] Authentication information (portal passwords the extension creates or the user types: stored encrypted locally)
- [x] User activity (after filling, it notices when the user corrects a field on the portal, to learn that answer)
- [x] Website content (reads form labels on the application page to know what to fill)

Leave unticked: Health, Financial and payment, Personal communications, Location, Web history.

Tick all three certifications:

- [x] I do not sell or transfer user data to third parties, outside of the approved use cases
- [x] I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- [x] I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL:** https://applypilot.owaisbuilds.com/privacy

## 5. Distribution tab

- **Payment:** Free
- **Visibility:** Public (or "Unlisted" first if you want to test the store install with a link before it shows in search)
- **Regions:** All regions

## 6. Submit

Click **Submit for review**. Leave "publish automatically after approval" on. Extensions with broad host permissions (`https://*/qisserver/*`) get an in-depth review, so expect it to take longer than a simple extension. You'll get an email when it's approved or if they need changes.

## 7. After approval

1. Copy the store link (`https://chromewebstore.google.com/detail/...`).
2. Put it in `apps/web/lib/site.ts` as `chromeStoreUrl`. The site's buttons switch to "Add to Chrome", and `/install` becomes optional.
3. Commit and push; Vercel redeploys the site.

## Updating later

Bump `version` in `apps/extension/package.json`, run `npm run zip:ext`, then in the dashboard: your item → **Package → Upload new package** → Submit for review.
