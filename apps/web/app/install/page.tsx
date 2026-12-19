import { SITE } from "@/lib/site";

export const metadata = { title: "Install ApplyPilot (beta)" };

const steps: [string, React.ReactNode][] = [
  ["Download", <>Download <b>applypilot-chrome.zip</b> and unzip it. You’ll get a folder called <code>chrome-mv3</code>.</>],
  ["Open extensions", <>In Chrome, go to <code className="rounded bg-ink/[0.06] px-1.5 py-0.5">chrome://extensions</code> and switch on <b>Developer mode</b> in the top right corner.</>],
  ["Load it", <>Click <b>Load unpacked</b> and choose the unzipped folder. Pin ApplyPilot from the puzzle-piece menu so it’s one click away.</>],
  ["Set up", <>Click the ApplyPilot icon. Setup starts in the side panel: drop your CV and transcripts and it reads your details from them.</>],
];

export default function Install() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <a href="/" className="flex items-center gap-2.5">
        <img src="/icon.svg" alt="" className="h-8 w-8 rounded-[8px]" />
        <span className="text-[19px] font-bold tracking-[-0.02em] [font-stretch:88%]">ApplyPilot</span>
      </a>
      <h1 className="display mt-12 text-[56px] sm:text-[72px]">Install the beta.</h1>
      <p className="mt-5 text-[18px] leading-[1.6] text-ink-2">
        ApplyPilot isn’t in the Chrome Web Store yet, so for now you install it yourself. It takes about a minute, and updates are a new download from the same link.
      </p>
      <a href={SITE.downloadUrl} className="mt-8 inline-flex items-center gap-2 rounded-full bg-ink px-7 py-4 text-[17px] font-semibold text-white hover:bg-black">
        Download applypilot-chrome.zip
      </a>
      <ol className="mt-12 space-y-4">
        {steps.map(([title, body], i) => (
          <li key={title} className="flex gap-4 rounded-2xl bg-white p-5 ring-1 ring-ink/10">
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-bold ${i === 3 ? "bg-ink text-hl" : "bg-hl"}`}>{i + 1}</span>
            <div>
              <h2 className="text-[18px] font-semibold">{title}</h2>
              <p className="mt-1 text-[16px] leading-[1.6] text-ink-2">{body}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-10 text-[15px] text-muted">
        The code is open source: <a className="underline" href={SITE.githubUrl}>read it on GitHub</a>. Chrome may show a reminder about developer-mode extensions; that’s expected for extensions installed this way.
      </p>
    </main>
  );
}
