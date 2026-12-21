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
        <li>Programmes you save from DAAD’s International Programmes database. ApplyPilot reads the public DAAD page in your browser when you press “Add to ApplyPilot” and stores the result with the rest of your data.</li>
        <li>Portal accounts you track, including passwords ApplyPilot creates for you or that you type into a registration form.</li>
        <li>Answers it learns when you fill a field it couldn’t, so it can fill the same question next time.</li>
        <li>Your settings, and an API key if you connect your own AI provider.</li>
      </ul>

      <H>Where it is stored</H>
      <p className="mt-3">
        Everything above is stored only in your browser, in IndexedDB, encrypted with AES-256-GCM. The key is created on your device and can’t be exported by any script. Uninstalling the extension or using “Delete vault” in its settings removes it.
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
          <b>To an AI provider, only if you choose one and press an AI button:</b> to match fields, the labels of fields it couldn’t match (for example “Geburtsort”) and the names of the profile fields you have, never the values. To draft a long answer, the question plus only the details you tick (for example your latest degree). With your own key this goes straight from your browser to the provider you chose; with Cloud it goes through our server.
        </li>
      </ul>
      <p className="mt-3">The ApplyPilot extension has no server on the free plan, uses no analytics or tracking, and never sells or shares your data.</p>
      <p className="mt-3">When you download ApplyPilot from this website, our server adds one to a daily download count. That count is all it keeps: no IP address, no cookie, nothing that could identify you. The website itself uses no analytics.</p>

      <H>Cloud plan</H>
      <p className="mt-3">Cloud is optional. Nothing on this page changes unless you sign up.</p>
      <ul className="mt-3 list-disc space-y-2 pl-5">
        <li>
          <b>Account:</b> Clerk (clerk.com) handles sign-in. We store your email and Clerk user ID.
        </li>
        <li>
          <b>Payments:</b> Polar (polar.sh) is our merchant of record. Polar collects your payment details and handles tax; we never see your card. We store your subscription status and renewal date.
        </li>
        <li>
          <b>Connected browsers:</b> when you connect a browser, the extension keeps a sign-in token in its encrypted vault. We store a hash of that token and a label like “Chrome on Mac” so you can disconnect it from your account page.
        </li>
        <li>
          <b>AI requests:</b> when you use Cloud AI, the text of that request goes through our server to DeepSeek and the answer comes back. We don&apos;t store the text. We count your requests and tokens per day to enforce the limits.
        </li>
      </ul>
      <p className="mt-3">Your profile and documents are never uploaded, on any plan. To delete your account, email or open an issue and we remove it, including your usage records.</p>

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
