import { SITE } from "@/lib/site";

export const metadata = { title: "Welcome to ApplyPilot Cloud", robots: { index: false } };

const steps: [string, React.ReactNode][] = [
  ["Find your key", <>Polar has emailed you a license key that starts with <b>AP-</b>. It’s also in your <a className="underline" href={SITE.cloudPortalUrl}>Polar customer portal</a>.</>],
  ["Open ApplyPilot", <>Click the ApplyPilot icon in Chrome and go to <b>Settings</b>.</>],
  ["Activate", <>Paste the key under <b>ApplyPilot Cloud</b> and press <b>Activate</b>. You can use the same key in up to five browsers.</>],
];

export default function CloudThanks() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <a href="/" className="flex items-center gap-2.5">
        <img src="/icon.svg" alt="" className="h-8 w-8 rounded-[8px]" />
        <span className="text-[19px] font-bold tracking-[-0.02em] [font-stretch:88%]">ApplyPilot</span>
      </a>
      <h1 className="display mt-12 text-[56px] sm:text-[72px]">You’re on Cloud.</h1>
      <p className="mt-5 text-[18px] leading-[1.6] text-ink-2">Thanks for supporting ApplyPilot. Three steps and the AI is switched on.</p>
      <ol className="mt-10 space-y-4">
        {steps.map(([title, body], i) => (
          <li key={title} className="flex gap-4 rounded-2xl bg-white p-5 ring-1 ring-ink/10">
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-bold ${i === 2 ? "bg-ink text-hl" : "bg-hl"}`}>{i + 1}</span>
            <div>
              <h2 className="text-[18px] font-semibold">{title}</h2>
              <p className="mt-1 text-[16px] leading-[1.6] text-ink-2">{body}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-10 text-[15px] text-muted">
        Don’t have ApplyPilot yet? <a className="underline" href="/install">Install it first</a>. To cancel or change your card, use the{" "}
        <a className="underline" href={SITE.cloudPortalUrl}>customer portal</a>; Cloud stays on until the end of the month you paid for.
      </p>
    </main>
  );
}
