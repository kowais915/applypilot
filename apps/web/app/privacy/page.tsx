export const metadata = { title: "Privacy · ApplyPilot" };

export default function Privacy() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-20 text-[16px] leading-relaxed text-ink-2">
      <a href="/" className="text-[15px] text-muted hover:text-ink">← ApplyPilot</a>
      <h1 className="mt-6 display text-[64px] text-ink">Privacy</h1>
      <p className="mt-2 text-sm text-muted">Draft. Replace with a reviewed policy before launch.</p>
      <h2 className="mt-10 text-xl font-semibold text-ink">Free plan</h2>
      <p className="mt-2">Your profile, documents and tracker are stored only in your browser, encrypted with a key derived from your passphrase. ApplyPilot runs no server for the free plan and collects no analytics from the extension.</p>
      <h2 className="mt-8 text-xl font-semibold text-ink">Bring-your-own AI</h2>
      <p className="mt-2">If you connect your own AI provider, field labels from forms you choose to fill are sent directly from your browser to that provider under their terms. Your API key stays in your encrypted vault.</p>
      <h2 className="mt-8 text-xl font-semibold text-ink">Cloud plan</h2>
      <p className="mt-2">Cloud adds an account, billing, AI requests through our proxy (DeepSeek), and end-to-end encrypted sync. Details will be published here before Cloud launches.</p>
    </main>
  );
}
