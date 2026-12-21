import type { ReactNode } from "react";
import { SITE } from "@/lib/site";
import { HeroDemo } from "@/components/HeroDemo";

export default function Home() {
  return (
    <>
      <Nav />
      <main>
        <Hero />
        <Portals />
        <Steps />
        <Report />
        <Rules />
        <Ai />
        <Pricing />
        {SITE.openSource && <OpenSource />}
        <Faq />
        <Closing />
      </main>
      <Footer />
    </>
  );
}

/* ───────── shared ───────── */

function Wrap({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-[1200px] px-5 sm:px-8 ${className}`}>{children}</div>;
}

function Logo({ className = "" }: { className?: string }) {
  return (
    <a href="#" className={`flex items-center gap-2.5 ${className}`} aria-label="ApplyPilot home">
      <img src="/icon.svg" alt="" width={32} height={32} className="h-8 w-8 rounded-[8px]" />
      <span className="text-[19px] font-bold tracking-[-0.02em] [font-stretch:88%]">ApplyPilot</span>
    </a>
  );
}

function GetButton({ size = "md", tone = "ink" }: { size?: "md" | "lg"; tone?: "ink" | "pen" }) {
  const base = `inline-flex items-center gap-2.5 rounded-full font-semibold transition ${size === "lg" ? "px-7 py-4 text-[17px]" : "px-5 py-2.5 text-[15px]"}`;
  const color = tone === "pen" ? "bg-pen text-white hover:bg-pen-deep" : "bg-ink text-white hover:bg-black";
  const label = SITE.chromeStoreUrl ? "Add to Chrome, it’s free" : "Get the extension";
  const sub = SITE.chromeStoreUrl ? null : <span className="rounded-full bg-white/15 px-2 py-0.5 text-[12px] font-medium">beta</span>;
  return (
    <a href={SITE.chromeStoreUrl ?? "/install"} className={`${base} ${color}`}>
      {label}
      {sub}
    </a>
  );
}

function H2({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <h2 className={`display text-[44px] sm:text-[64px] ${className}`}>{children}</h2>;
}

/* ───────── nav ───────── */

function Nav() {
  return (
    <header className="sticky top-0 z-40 border-b border-ink/[0.07] bg-paper/80 backdrop-blur-md">
      <Wrap className="flex h-[68px] items-center justify-between">
        <Logo />
        <nav className="hidden items-center gap-8 text-[15px] text-ink-2 md:flex">
          <a href="#how" className="hover:text-ink">How it works</a>
          <a href="#rules" className="hover:text-ink">What it never does</a>
          <a href="#pricing" className="hover:text-ink">Pricing</a>
          <a href="#faq" className="hover:text-ink">FAQ</a>
        </nav>
        <div className="hidden sm:block">
          <GetButton />
        </div>
      </Wrap>
    </header>
  );
}

/* ───────── hero ───────── */

function Hero() {
  return (
    <section className="relative overflow-hidden pb-20 pt-14 sm:pt-20">
      <div className="graph pointer-events-none absolute inset-x-0 top-0 h-[560px] opacity-70 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
      <Wrap className="relative">
        <div className="grid gap-10 lg:grid-cols-[1.6fr_1fr] lg:items-end">
          <h1 className="display text-[60px] sm:text-[96px] lg:text-[104px]">
            <span className="marker">Uni applications,</span>
            <br />
            <span className="text-pen">filled in for you.</span>
          </h1>
          <div className="max-w-md lg:pb-3">
            <p className="text-[19px] leading-[1.55] text-ink-2">
              ApplyPilot fills German university portals like <span className="whitespace-nowrap">uni-assist</span> and HISinOne with your details and documents. You check everything, then press Submit yourself.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
              <GetButton size="lg" tone="pen" />
              <span className="text-[14px] text-muted">Free, and your data stays in your browser</span>
            </div>
          </div>
        </div>
        <div className="mt-14 sm:mt-16">
          <HeroDemo />
        </div>
      </Wrap>
    </section>
  );
}

/* ───────── portals ───────── */

function Portals() {
  const items = ["uni-assist (My assist)", "HISinOne", "CAMPUSonline", "myBTU", "STiNE", "Any other portal"];
  return (
    <section className="border-y border-ink/[0.08] bg-white">
      <Wrap className="flex flex-col gap-4 py-7 md:flex-row md:items-center md:justify-between">
        <p className="text-[15px] font-semibold">Works on</p>
        <ul className="flex flex-wrap gap-x-7 gap-y-2 text-[17px] text-ink-2 [font-stretch:88%]">
          {items.map((i) => (
            <li key={i} className="font-medium">{i}</li>
          ))}
        </ul>
      </Wrap>
    </section>
  );
}

/* ───────── steps (a real sequence) ───────── */

function Steps() {
  const steps = [
    ["Drop in your PDFs", "CV, degree, transcript, language certificate, recommendation letters, all at once. ApplyPilot sorts them and reads your name, birth date, grades and test scores from them."],
    ["Check what it found", "One short page shows what it read and the few things it couldn’t, like your address. Your German grade is worked out for you."],
    ["Press the yellow button", "On the portal, press Fill with ApplyPilot. It fills the registration form and the application, and uploads the right files."],
    ["Check, then submit", "The report lists what was filled, what was attached and what to double-check. You tick the declaration and press Submit."],
  ];
  return (
    <section id="how" className="py-24 sm:py-32">
      <Wrap>
        <div className="grid gap-6 lg:grid-cols-[1fr_1fr] lg:items-end">
          <H2>Fill in your details once, not on every portal.</H2>
          <p className="max-w-md text-[18px] leading-[1.6] text-ink-2 lg:justify-self-end">
            Most applicants type the same forty fields into five portals, in two languages, with a different grade scale each time. ApplyPilot does that part for you.
          </p>
        </div>
        <ol className="relative mt-16 grid gap-10 md:grid-cols-4 md:gap-6">
          <span className="absolute left-[19px] top-5 hidden h-[2px] w-[calc(100%-40px)] bg-[repeating-linear-gradient(90deg,var(--color-ink)_0_6px,transparent_6px_12px)] opacity-25 md:block" aria-hidden />
          {steps.map(([title, body], i) => (
            <li key={title} className="relative">
              <span className={`relative flex h-10 w-10 items-center justify-center rounded-full text-[17px] font-bold ${i === 3 ? "bg-pen text-white" : "bg-hl text-ink"}`}>{i + 1}</span>
              <h3 className="display-md mt-6 text-[26px]">{title}</h3>
              <p className="mt-3 text-[16px] leading-[1.6] text-ink-2">{body}</p>
            </li>
          ))}
        </ol>
      </Wrap>
    </section>
  );
}

/* ───────── report ───────── */

function Report() {
  const rows: [string, string, "ok" | "file" | "check" | "you"][] = [
    ["Final grade", "3.52 on a 4.00 to 2.00 scale (German 1.7)", "ok"],
    ["Degree and transcript", "Merged into one PDF, compressed from 3.4 to 1.8 MB", "file"],
    ["Consecutive master’s?", "Guessed “No” from your profile", "check"],
    ["Credit overview slot", "No exact match, so your transcript was attached", "check"],
    ["Password", "Created for you, saved encrypted and offered to Chrome", "ok"],
    ["Declaration", "Left unticked for you", "you"],
    ["Submit", "Left for you. Pay the portal fee afterwards.", "you"],
  ];
  const tag = {
    ok: ["Filled", "bg-hl text-ink"],
    file: ["Attached", "bg-hl text-ink"],
    check: ["Check", "bg-white text-ink ring-1 ring-ink/25"],
    you: ["You", "bg-ink text-hl"],
  } as const;
  return (
    <section className="bg-ink py-24 text-white sm:py-32">
      <Wrap className="grid gap-14 lg:grid-cols-[1fr_1.2fr] lg:items-center">
        <div>
          <H2>You see everything it did.</H2>
          <p className="mt-6 max-w-md text-[18px] leading-[1.6] text-white/80">
            Every page gets a screenshot, and every value links back to the field it went into. Anything ApplyPilot wasn’t sure about is listed first, with a button that jumps to it. You can export the report as a PDF to keep.
          </p>
        </div>
        <div className="relative">
          <div className="absolute -inset-3 rotate-[1.2deg] rounded-[14px] bg-white/10" aria-hidden />
          <div className="relative overflow-hidden rounded-[10px] bg-white text-ink shadow-2xl">
            <div className="flex items-center justify-between border-b border-ink/10 px-5 py-4">
              <div>
                <p className="text-[15px] font-semibold">M.Sc. Data Science</p>
                <p className="text-[13px] text-muted">Universität Beispielstadt, winter 2027/28</p>
              </div>
              <span className="rounded-full bg-hl px-3 py-1 text-[13px] font-semibold">Ready for you</span>
            </div>
            <ul className="divide-y divide-ink/[0.07]">
              {rows.map(([field, text, kind]) => (
                <li key={field} className="grid grid-cols-[84px_1fr_auto] items-center gap-4 px-5 py-3.5 text-[15px]">
                  <span className={`justify-self-start rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${tag[kind][1]}`}>{tag[kind][0]}</span>
                  <span>
                    <span className="font-semibold">{field}</span>
                    <span className="text-ink-2">: {text}</span>
                  </span>
                  {kind === "check" ? <span className="text-[13px] font-semibold text-ink underline underline-offset-2">Jump to field</span> : <span />}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Wrap>
    </section>
  );
}

/* ───────── rules ───────── */

function Rules() {
  const rules: [string, string][] = [
    ["Press Submit", "Submit, Absenden, Bewerbung abschicken and every variation are blocked in English and German. It also tracks where it is in the flow and stops before the last step."],
    ["Pay", "Payment buttons and checkout pages are off-limits. Fees go from you straight to the portal."],
    ["Answer security questions", "Captchas, security questions and email codes are yours. It waits, and picks up again once you’re through."],
    ["Tick declarations", "Every “I confirm”, “Ich versichere”, terms and privacy box stays empty and goes on your list."],
    ["Make things up", "If your profile doesn’t have a value, the field stays empty and gets flagged."],
    ["Send your data anywhere", "Your profile and documents are encrypted in your browser with a key that never leaves it. The free version has no server."],
  ];
  return (
    <section id="rules" className="py-24 sm:py-32">
      <Wrap>
        <div className="grid gap-6 lg:grid-cols-[1fr_1fr] lg:items-end">
          <H2>Six things it will never do.</H2>
          <p className="max-w-md text-[18px] leading-[1.6] text-ink-2 lg:justify-self-end">
            An application is your own legal statement. ApplyPilot does the typing; everything binding stays with you.
          </p>
        </div>
        <div className="mt-14 border-t-2 border-ink">
          {rules.map(([title, body]) => (
            <div key={title} className="grid gap-2 border-b border-ink/15 py-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-10">
              <h3 className="display-md flex items-center gap-3 text-[30px] sm:text-[36px]">
                <span className="rounded-[6px] bg-ink px-2 py-0.5 text-hl">Never</span>
                <span className="text-ink">{title.toLowerCase()}</span>
              </h3>
              <p className="max-w-xl text-[17px] leading-[1.6] text-ink-2 md:pt-2">{body}</p>
            </div>
          ))}
        </div>
      </Wrap>
    </section>
  );
}

/* ───────── ai ───────── */

function Ai() {
  const providers = ["DeepSeek with Cloud", "Your DeepSeek key", "OpenAI", "Anthropic", "Any OpenAI-compatible API", "Ollama on your machine", "Chrome’s built-in AI"];
  return (
    <section className="graph border-y border-ink/[0.08] py-24 sm:py-28">
      <Wrap className="grid gap-12 lg:grid-cols-2 lg:items-center">
        <div className="rounded-2xl bg-paper/90 p-1 lg:bg-transparent lg:p-0">
          <H2 className="!text-[40px] sm:!text-[56px]">AI only where the rules run out.</H2>
          <p className="mt-6 max-w-lg text-[18px] leading-[1.6] text-ink-2">
            Known portals are filled by exact rules, no AI. When a form has fields ApplyPilot doesn&apos;t know, one click asks an AI which of your profile fields they mean; it sees the field names, never your answers. It can also draft long answers from the details you tick, for you to edit. Use Cloud, or your own key for free.
          </p>
        </div>
        <ul className="flex flex-wrap gap-2.5 lg:justify-end">
          {providers.map((p, i) => (
            <li key={p} className={`rounded-full px-4 py-2.5 text-[15px] font-medium ${i === 0 ? "bg-hl text-ink" : "bg-white text-ink ring-1 ring-ink/15"}`}>
              {p}
            </li>
          ))}
        </ul>
      </Wrap>
    </section>
  );
}

/* ───────── pricing ───────── */

function Pricing() {
  const free = [
    "Fills uni-assist, HISinOne and other portals",
    "Registration pages, uploads, PDF compression and merging",
    "Report with screenshots, exportable as PDF",
    "Encrypted vault on your device",
    "Application and deadline tracker",
    "AI help with your own key, or a model on your own computer",
  ];
  const cloud = [
    "Everything in Free",
    "AI included, no key or setup: fills fields it doesn’t recognise and drafts long answers",
    "Up to 100 AI requests a day",
    "One account for all your browsers",
    "Cancel any time",
  ];
  return (
    <section id="pricing" className="py-24 sm:py-32">
      <Wrap>
        <H2 className="max-w-3xl">ApplyPilot is free. Only the AI costs money.</H2>
        <p className="mt-6 max-w-2xl text-[18px] leading-[1.6] text-ink-2">
          Filling forms, the tracker, your documents: all free, for good. The AI is different. Every AI request costs me money, and so does the server that runs it. So if you want to use my AI, it’s $1.99 a month, which just about covers that. Rather not pay? Use your own AI key or a model on your own computer, and everything stays free. It’s open source, so you can even host the whole thing yourself.
        </p>
        <div className="mt-14 grid gap-6 md:grid-cols-2">
          <Plan name="Free" price="$0" note="forever" items={free} cta={<GetButton />} />
          <Plan
            name="Cloud"
            price={`$${SITE.cloudPriceUsd}`}
            note="a month, to cover the AI and server"
            items={cloud}
            featured
            cta={
              SITE.cloudAvailable ? (
                <a href={SITE.cloudUpgradeUrl} className="inline-flex rounded-full bg-ink px-5 py-2.5 text-[15px] font-semibold text-white hover:bg-black">
                  Start Cloud
                </a>
              ) : (
                <span className="inline-flex rounded-full bg-ink px-5 py-2.5 text-[15px] font-semibold text-white">Cloud opens soon</span>
              )
            }
          />
        </div>
        <p className="mt-8 max-w-2xl text-[15px] text-muted">
          Application fees, such as uni-assist’s, are separate. You pay them directly on the portal; ApplyPilot never handles them.
        </p>
      </Wrap>
    </section>
  );
}

function Plan({ name, price, note, items, cta, featured = false }: { name: string; price: string; note: string; items: string[]; cta: ReactNode; featured?: boolean }) {
  return (
    <div className={`flex flex-col rounded-[22px] p-8 sm:p-10 ${featured ? "bg-hl" : "bg-white ring-1 ring-ink/10"}`}>
      <p className="text-[20px] font-bold">{name}</p>
      <p className="mt-4 flex items-baseline gap-2">
        <span className="display text-[84px]">{price}</span>
        <span className="text-[16px] text-ink-2">{note}</span>
      </p>
      <ul className="mt-8 flex-1 space-y-3 text-[16px]">
        {items.map((i) => (
          <li key={i} className="flex gap-3">
            <svg width="18" height="18" viewBox="0 0 18 18" className="mt-[3px] shrink-0" aria-hidden>
              <path d="M3.5 9.5l3.5 3.5 7.5-8" stroke="#15171c" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="text-ink-2">{i}</span>
          </li>
        ))}
      </ul>
      <div className="mt-10">{cta}</div>
    </div>
  );
}

/* ───────── open source ───────── */

function OpenSource() {
  return (
    <section className="pb-24 sm:pb-32">
      <Wrap>
        <div className="grid gap-10 rounded-[22px] bg-ink p-8 text-white sm:p-12 lg:grid-cols-[1fr_1fr] lg:items-center">
          <div>
            <h2 className="display text-[40px] sm:text-[56px]">Read the code that handles your passport.</h2>
            <p className="mt-5 max-w-lg text-[17px] leading-[1.6] text-white/75">
              The extension is open source, so you can check that it never submits, never pays and never sends your data anywhere. If your university’s portal is missing, an adapter is a small file you or anyone else can add.
            </p>
            {SITE.githubUrl && (
              <a href={SITE.githubUrl} className="mt-7 inline-flex rounded-full bg-white px-5 py-2.5 text-[15px] font-semibold text-ink">
                View on GitHub
              </a>
            )}
          </div>
          <pre className="overflow-x-auto rounded-xl bg-white/[0.06] p-5 font-mono text-[13.5px] leading-[1.75] text-white/90 ring-1 ring-white/10">
{`classifyControl("Bewerbung abschicken")
`}<span className="text-hl">{`// "submit": never clicked`}</span>{`

classifyControl("Choose payment option")
`}<span className="text-hl">{`// "payment": never clicked`}</span>{`

isDeclaration("Ich versichere, dass …")
`}<span className="text-hl">{`// true: left for you`}</span>
          </pre>
        </div>
      </Wrap>
    </section>
  );
}

/* ───────── faq ───────── */

function Faq() {
  const qa: [string, string][] = [
    ["Does it submit my application?", "No. It stops on the last page before Submit, every time. You read the report, tick the declaration and press Submit yourself."],
    ["Where is my data stored?", "In your browser, encrypted with AES-256 using a key that can’t be exported from it. On the free plan nothing goes to any server."],
    ["Which portals does it work on?", "uni-assist and HISinOne come first, then CAMPUSonline and others. On any other form, a matcher that reads English and German labels fills what it’s confident about, flags the rest, and remembers your corrections next time."],
    ["What if it fills something wrong?", "Uncertain answers are flagged in the report with a link straight to the field. Every value is read back after filling, and the page’s own error messages are picked up too."],
    ["What about passwords?", "When you register, ApplyPilot creates a strong password that fits the portal’s rules, keeps it encrypted in your vault, and Chrome offers to save it to your Google account. Next time it fills the login for you. You can always type your own instead."],
    ["Will it make a second account by mistake?", "It checks your saved accounts first. If you already have one on that portal, it takes you to the login instead. The final Create account click is always yours."],
    ["Why does Cloud cost money if ApplyPilot is free?", "Because the AI isn’t free to run. Each request goes to a paid AI service, and the server has to stay up. $1.99 a month covers that; it isn’t a profit machine. If you’d rather not pay, put your own AI key in Settings, or run a model on your own computer with Ollama. ApplyPilot itself is free either way."],
    ["Is it connected to uni-assist or any university?", "No. ApplyPilot is independent software. It doesn’t change how portals work or take payments for them, and you’re responsible for what you submit."],
  ];
  return (
    <section id="faq" className="border-t border-ink/[0.08] py-24 sm:py-32">
      <Wrap className="grid gap-12 lg:grid-cols-[1fr_1.6fr]">
        <H2>Questions people ask.</H2>
        <div className="border-t-2 border-ink">
          {qa.map(([q, a]) => (
            <details key={q} className="group border-b border-ink/15 py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-[19px] font-semibold">
                {q}
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink/[0.06] text-[18px] transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 max-w-2xl text-[16px] leading-[1.65] text-ink-2">{a}</p>
            </details>
          ))}
        </div>
      </Wrap>
    </section>
  );
}

/* ───────── closing ───────── */

function Closing() {
  return (
    <section className="pb-24">
      <Wrap>
        <div className="graph relative overflow-hidden rounded-[22px] bg-white px-6 py-16 text-center ring-1 ring-ink/10 sm:py-24">
          <h2 className="display mx-auto max-w-4xl text-[52px] sm:text-[88px]">
            <span className="marker">Start it, make a coffee,</span> <span className="text-pen">come back and submit.</span>
          </h2>
          <div className="mt-10 flex justify-center">
            <GetButton size="lg" tone="pen" />
          </div>
        </div>
      </Wrap>
    </section>
  );
}

/* ───────── footer ───────── */

function Footer() {
  return (
    <footer className="border-t border-ink/[0.08] bg-white">
      <Wrap className="flex flex-col gap-8 py-12 md:flex-row md:justify-between">
        <div className="max-w-md">
          <Logo />
          <p className="mt-4 text-[14px] leading-[1.6] text-muted">
            Independent software. Not affiliated with, endorsed by or connected to uni-assist e.V., HIS eG, CAMPUSonline or any university. Product names belong to their owners. You remain responsible for checking and submitting your applications.
          </p>
        </div>
        <nav className="flex gap-8 text-[15px] text-ink-2">
          <a href="#how" className="hover:text-ink">How it works</a>
          <a href="#pricing" className="hover:text-ink">Pricing</a>
          <a href="/privacy" className="hover:text-ink">Privacy</a>
          {SITE.githubUrl && <a href={SITE.githubUrl} className="hover:text-ink">GitHub</a>}
        </nav>
      </Wrap>
    </footer>
  );
}
