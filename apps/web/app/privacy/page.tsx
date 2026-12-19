export const metadata = { title: "Privacy · ApplyPilot" };

function H({ children }: { children: React.ReactNode }) {
  return <h2 className="mt-10 text-[20px] font-semibold text-ink">{children}</h2>;
}

export default function Privacy() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-20 text-[16px] leading-relaxed text-ink-2">
      <a href="/" className="text-[15px] text-muted hover:text-ink">
        ← ApplyPilot
      </a>
      <h1 className="display mt-6 text-[64px] text-ink">Privacy</h1>
      <p className="mt-2 text-sm text-muted">Last updated 19 December 2026</p>

      <p className="mt-8">
        ApplyPilot is a Chrome extension that fills university application forms for you. This page explains what it stores, where, and what leaves your computer. Short version: on the free plan, nothing does.
      </p>

      <H>What ApplyPilot stores</H>
      <ul className="mt-3 list-disc space-y-2 pl-5">
        <li>Your profile: name, date and place of birth, nationality, contact details, address, education, grades, language test results and work history.</li>
        <li>Documents you add (for example CV, transcripts, certificates) and the details read from them.</li>
        <li>Portal accounts you track, including passwords ApplyPilot creates for you or that you type into a registration form.</li>
        <li>Answers it learns when you fill a field it couldn’t, so it can fill the same question next time.</li>
        <li>Your settings, and an API key if you connect your own AI provider.</li>
      </ul>

      <H>Where it is stored</H>
      <p className="mt-3">
        Everything above is stored only in your browser, in IndexedDB, encrypted with AES-256-GCM. The key is created on your device and can’t be exported by any script; you can also add a passphrase. Uninstalling the extension or using “Delete vault” in its settings removes it.
      </p>

      <H>What leaves your computer</H>
      <ul className="mt-3 list-disc space-y-2 pl-5">
        <li>
          <b>To the university portal you’re on:</b> the values ApplyPilot fills into that portal’s form, which the portal receives when you submit it. ApplyPilot only fills; you press Submit.
        </li>
        <li>
          <b>To Chrome’s password manager:</b> when you register, Chrome may offer to save the password to your Google account. That is Chrome’s feature and is your choice.
        </li>
        <li>
          <b>To an AI provider, only if you connect one:</b> the text labels of form fields it couldn’t match (for example “Date of birth”), never your answers or documents, sent directly from your browser to the provider you chose.
        </li>
      </ul>
      <p className="mt-3">ApplyPilot has no server on the free plan, uses no analytics or tracking, and never sells or shares your data.</p>

      <H>Cloud plan</H>
      <p className="mt-3">
        Cloud is optional. Payments are handled by Polar (polar.sh), our merchant of record: Polar collects your email and payment details and issues your license key. We never see your card.
      </p>
      <p className="mt-3">
        When you activate a key, the extension sends that key, a label such as “Chrome on Mac” and Polar’s activation ID to Polar, and checks again about once a day. The key is stored in your encrypted vault and is left out of profile exports. Nothing is sent to Polar if you don’t use Cloud.
      </p>
      <p className="mt-3">AI requests through our server will be described here before that feature goes live.</p>

      <H>Contact</H>
      <p className="mt-3">
        Questions or concerns: open an issue at{" "}
        <a className="underline" href="https://github.com/kowais915/applypilot/issues">
          github.com/kowais915/applypilot
        </a>
        .
      </p>
    </main>
  );
}
