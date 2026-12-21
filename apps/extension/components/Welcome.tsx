import { useRef, useState } from "react";
import { DOCUMENT_LABEL_NAMES, extractProfile, formatGermanGrade, type DocText, type DocumentMeta, type VaultData } from "@applypilot/core";
import { useData, useStore } from "@/lib/store";
import { storeFile } from "@/lib/docs";
import { pdfText } from "@/lib/pdftext";
import { applyHits, type Sources } from "@/lib/prefill";
import { setOnboarded } from "@/lib/onboarding";
import { Button, CountrySelect, cx, DateInput, EMAIL, Num, Select, Text, ValidatedText } from "./ui";

type Step = "drop" | "check" | "done";

/**
 * First run. Three screens, no menus to find:
 *  1. Drop every document at once → stored encrypted, labelled, read.
 *  2. One page with what we found + the few essentials we couldn't.
 *  3. Pin + go: open a portal, press the yellow button.
 */
/**
 * Setup. Shown in the side panel the first time ApplyPilot is opened (compact),
 * and available full-page via welcome.html for more room.
 */
export function Welcome({ compact = false, onFinish }: { compact?: boolean; onFinish?: () => void }) {
  const store = useStore();
  const finish = async () => {
    await setOnboarded();
    if (onFinish) onFinish();
    else window.close();
  };
  const [step, setStep] = useState<Step>("drop");
  const [sources, setSources] = useState<Sources>({});
  const [unread, setUnread] = useState<string[]>([]);

  if (store.status === "locked") {
    return (
      <Shell compact={compact}>
        <p className="text-[15px]">Your vault still has a passphrase from an earlier version. Open the side panel and unlock it once (the lock is then removed), then come back to this tab.</p>
      </Shell>
    );
  }
  if (store.status !== "unlocked") return <Shell compact={compact}>Loading…</Shell>;

  return (
    <Shell step={step} compact={compact}>
      {step === "drop" && (
        <DropStep
          onDone={(s, u) => {
            setSources(s);
            setUnread(u);
            setStep("check");
          }}
          onSkip={() => void finish()}
        />
      )}
      {step === "check" && <CheckStep sources={sources} unread={unread} onDone={() => setStep("done")} />}
      {step === "done" && <DoneStep onFinish={() => void finish()} compact={compact} />}
    </Shell>
  );
}

function Shell({ children, step, compact }: { children: React.ReactNode; step?: Step; compact?: boolean }) {
  const steps: [Step, string][] = [
    ["drop", "Add documents"],
    ["check", "Check details"],
    ["done", "Start applying"],
  ];
  const idx = steps.findIndex(([s]) => s === step);
  if (compact)
    return (
      <div className="min-h-screen bg-paper">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-paper/95 px-3 py-2.5 backdrop-blur">
          <div className="flex items-center gap-2">
            <img src="/icon/32.png" alt="" className="h-6 w-6 rounded-[5px]" />
            <span className="font-semibold">ApplyPilot</span>
          </div>
          {step && (
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-muted">
                Step {idx + 1} of 3
              </span>
              <div className="flex gap-1" aria-hidden>
                {steps.map(([s], i) => (
                  <span key={s} className={cx("h-1.5 w-5 rounded-full", i < idx ? "bg-mark" : i === idx ? "bg-ink" : "bg-line")} />
                ))}
              </div>
            </div>
          )}
        </header>
        <main className="px-3.5 py-5 text-[13px]">{children}</main>
        {step === "check" && (
          <p className="px-3.5 pb-5 text-center text-[12px] text-muted">
            Need more room?{" "}
            <button className="underline" onClick={() => void chrome.tabs.create({ url: chrome.runtime.getURL("/welcome.html") })}>
              Open larger
            </button>
          </p>
        )}
      </div>
    );
  return (
    <div className="min-h-screen bg-paper">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <img src="/icon/128.png" alt="" className="h-8 w-8 rounded-[7px]" />
            <span className="text-[18px] font-bold tracking-tight">ApplyPilot</span>
          </div>
          {step && (
            <ol className="flex gap-1.5 text-[13px]">
              {steps.map(([s, l], i) => (
                <li key={s} className={cx("rounded-full px-3 py-1", i === idx ? "bg-ink text-white" : i < idx ? "bg-mark" : "text-muted")}>
                  {i + 1}. {l}
                </li>
              ))}
            </ol>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-6 py-10 text-[14px]">{children}</main>
    </div>
  );
}

/* ───────── 1. drop ───────── */

function DropStep({ onDone, onSkip }: { onDone: (s: Sources, unread: string[]) => void; onSkip: () => void }) {
  const [data, update] = useData();
  const { vault, flush } = useStore();
  const input = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<{ id: string; name: string; status: string }[]>([]);
  const [busy, setBusy] = useState(false);
  // accumulated across drops, so documents can be added one at a time
  const texts = useRef<DocText[]>([]);
  const unread = useRef<string[]>([]);
  const sources = useRef<Sources>({});
  const metasAll = useRef<DocumentMeta[]>([]);
  // the vault as it was before this setup, so each batch re-reads ALL documents and the best source wins
  const base = useRef<VaultData | null>(null);

  async function take(files: FileList | null) {
    if (!files?.length || !vault || busy) return;
    base.current ??= data;
    setBusy(true);
    const list = Array.from(files).map((f) => ({ f, id: crypto.randomUUID() }));
    setItems((cur) => [...cur, ...list.map(({ f, id }) => ({ id, name: f.name, status: "Reading…" }))]);
    const metas: DocumentMeta[] = [];
    for (const { f, id } of list) {
      let text = "";
      let pages: number | undefined;
      if (f.name.toLowerCase().endsWith(".pdf")) {
        try {
          const r = await pdfText(await f.arrayBuffer());
          text = r.text;
          pages = r.pages;
        } catch {
          /* unreadable pdf */
        }
      }
      const meta = await storeFile(vault, f, text, pages);
      let status = "Too large, skipped";
      if (meta) {
        metas.push(meta);
        status = DOCUMENT_LABEL_NAMES[meta.label];
        if (text.trim().length > 40) texts.current.push({ fileName: f.name, label: meta.label, text });
        else {
          unread.current.push(f.name);
          status += " · scanned, saved as is";
        }
      }
      setItems((cur) => cur.map((x) => (x.id === id ? { ...x, status } : x)));
    }
    const b = base.current!;
    const known = new Set(b.documents.map((d) => d.sha256));
    for (const m of metas) if (!known.has(m.sha256) && !metasAll.current.some((x) => x.sha256 === m.sha256)) metasAll.current.push(m);
    const r = applyHits({ ...b, documents: [...b.documents, ...metasAll.current] }, extractProfile(texts.current));
    sources.current = r.sources;
    update(() => r.data);
    await flush();
    setBusy(false);
  }

  const found = Object.keys(sources.current).length;

  return (
    <div>
      <h1 className="text-[26px] sm:text-[36px] font-extrabold leading-tight tracking-tight [font-stretch:80%]">Drop all your application documents here.</h1>
      <p className="mt-3 max-w-xl text-[14px] text-ink/75 sm:text-[16px]">
        CV, degree, transcript, language certificate, recommendation letters, passport. Add them all at once or one by one. ApplyPilot sorts them and reads your details from them, so you don’t have to type them.
      </p>
      <div
        className={cx("mt-8 flex flex-col items-center rounded-2xl border-2 border-dashed bg-white px-6 text-center transition", items.length ? "py-8" : "py-14", busy ? "border-ink/20" : "border-ink/30 hover:border-ink")}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void take(e.dataTransfer.files);
        }}
      >
        <p className="text-[18px] font-semibold">{items.length ? "Drop more documents here" : "Drag your PDFs here"}</p>
        <p className="mb-5 mt-1 text-muted">or</p>
        <input
          ref={input}
          type="file"
          multiple
          accept="application/pdf,image/*"
          className="hidden"
          onChange={(e) => {
            void take(e.target.files);
            e.target.value = "";
          }}
        />
        <Button className="!bg-mark px-6 py-3 text-[15px] !text-ink" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? "Reading your documents…" : items.length ? "Add more files" : "Choose files"}
        </Button>
        <p className="mt-5 text-[12.5px] text-muted">Encrypted and kept in this browser. Nothing is uploaded.</p>
      </div>
      {items.length > 0 && (
        <ul className="mt-6 divide-y divide-line rounded-xl bg-white ring-1 ring-line">
          {items.map((it) => (
            <li key={it.id} className="flex justify-between gap-3 px-4 py-2.5">
              <span className="truncate">{it.name}</span>
              <span className={cx("shrink-0", it.status === "Reading…" ? "text-muted" : "font-medium")}>{it.status}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-8 flex flex-wrap items-center gap-4">
        {items.length > 0 && (
          <Button className="!bg-ink px-6 py-3 text-[15px] text-white" disabled={busy} onClick={() => onDone(sources.current, unread.current)}>
            {busy ? "Reading…" : found ? `Continue · ${found} details found` : "Continue"}
          </Button>
        )}
        <button className="text-[13px] text-muted underline" onClick={() => (items.length ? onDone(sources.current, unread.current) : onSkip())}>
          {items.length ? "Skip to checking details" : "Skip setup for now"}
        </button>
      </div>
    </div>
  );
}

/* ───────── 2. check ───────── */

function CheckStep({ sources, unread, onDone }: { sources: Sources; unread: string[]; onDone: () => void }) {
  const [data, update] = useData();
  const { flush } = useStore();
  const p = data.profile.personal;
  const deg = data.profile.degrees[0];
  const lt = data.profile.languageTests[0];
  const sp = (patch: Partial<typeof p>) => update((d) => ({ ...d, profile: { ...d.profile, personal: { ...d.profile.personal, ...patch } } }));
  const sa = (patch: Partial<typeof p.address>) => sp({ address: { ...p.address, ...patch } });
  const sd = (patch: Partial<NonNullable<typeof deg>>) =>
    update((d) => {
      const list = [...d.profile.degrees];
      list[0] = { ...(list[0] ?? { id: crypto.randomUUID(), period: {} }), ...patch };
      return { ...d, profile: { ...d.profile, degrees: list } };
    });

  const found = Object.keys(sources).length;
  const german = deg?.grade !== undefined && deg.scaleMax !== undefined && deg.scaleMin !== undefined && deg.scaleMax !== deg.scaleMin ? formatGermanGrade(deg.grade, deg.scaleMax, deg.scaleMin) : null;

  return (
    <div>
      <h1 className="text-[26px] sm:text-[36px] font-extrabold leading-tight tracking-tight [font-stretch:80%]">
        {found ? `We found ${found} details. Check them and fill the gaps.` : "Fill in the essentials once."}
      </h1>
      <p className="mt-3 max-w-xl text-[14px] text-ink/75 sm:text-[16px]">
        Yellow fields came from your documents. Fields with a black edge are needed by most portals. Everything else can wait in your profile.
      </p>
      {unread.length > 0 && (
        <p className="mt-4 rounded-lg bg-white px-4 py-3 ring-1 ring-line">
          Couldn’t read text from {unread.join(", ")}. They look scanned; they’re saved and will still be uploaded.
        </p>
      )}

      <Section title="You">
        <G label="First name(s) as in passport" src={sources["personal.firstNames"]} need={!p.firstNames}>
          <Text value={p.firstNames} onChange={(v) => sp({ firstNames: v })} />
        </G>
        <G label="Last name" src={sources["personal.lastName"]} need={!p.lastName}>
          <Text value={p.lastName} onChange={(v) => sp({ lastName: v })} />
        </G>
        <G label="Gender" src={sources["personal.gender"]} need={!p.gender}>
          <Select value={p.gender} onChange={(v) => sp({ gender: v, salutation: v === "male" ? "mr" : v === "female" ? "ms" : p.salutation })} options={[["male", "Male"], ["female", "Female"], ["diverse", "Diverse"], ["unspecified", "Prefer not to say"]]} />
        </G>
        <G label="Date of birth" src={sources["personal.dateOfBirth"]} need={!p.dateOfBirth}>
          <DateInput value={p.dateOfBirth} onChange={(v) => sp({ dateOfBirth: v })} />
        </G>
        <G label="Place of birth" src={sources["personal.placeOfBirth"]} need={!p.placeOfBirth}>
          <Text value={p.placeOfBirth} onChange={(v) => sp({ placeOfBirth: v })} />
        </G>
        <G label="Country of birth" src={sources["personal.countryOfBirth"]}>
          <CountrySelect value={p.countryOfBirth} onChange={(v) => sp({ countryOfBirth: v })} />
        </G>
        <G label="Nationality" src={sources["personal.nationality"]} need={!p.nationality}>
          <CountrySelect value={p.nationality} onChange={(v) => sp({ nationality: v })} />
        </G>
      </Section>

      <Section title="Contact">
        <G label="Email" src={sources["personal.email"]} need={!p.email}>
          <ValidatedText type="email" pattern={EMAIL} value={p.email} onChange={(v) => sp({ email: v })} />
        </G>
        <G label="Phone" src={sources["personal.phone"]}>
          <Text type="tel" value={p.phone} onChange={(v) => sp({ phone: v })} placeholder="+92 300 1234567" />
        </G>
        <G label="Street" src={sources["personal.address.street"]} need={!p.address.street}>
          <Text value={p.address.street} onChange={(v) => sa({ street: v })} />
        </G>
        <G label="House number">
          <Text value={p.address.houseNumber} onChange={(v) => sa({ houseNumber: v })} />
        </G>
        <G label="Postcode" src={sources["personal.address.postalCode"]} need={!p.address.postalCode}>
          <Text value={p.address.postalCode} onChange={(v) => sa({ postalCode: v })} />
        </G>
        <G label="City" src={sources["personal.address.city"]} need={!p.address.city}>
          <Text value={p.address.city} onChange={(v) => sa({ city: v })} />
        </G>
        <G label="Country you live in" src={sources["personal.address.country"]} need={!p.address.country}>
          <CountrySelect value={p.address.country} onChange={(v) => sa({ country: v })} />
        </G>
      </Section>

      <Section title="Your degree">
        <G label="University" src={sources["degree.institution"]} wide>
          <Text value={deg?.institution} onChange={(v) => sd({ institution: v })} />
        </G>
        <G label="Degree" src={sources["degree.degreeType"]}>
          <Text value={deg?.degreeType} onChange={(v) => sd({ degreeType: v })} placeholder="Bachelor of Science" />
        </G>
        <G label="Subject" src={sources["degree.subject"]}>
          <Text value={deg?.subject} onChange={(v) => sd({ subject: v })} />
        </G>
        <G label="Your grade" src={sources["degree.grade"]} need={deg?.grade === undefined}>
          <Num value={deg?.grade} onChange={(v) => sd({ grade: v })} />
        </G>
        <G label="Best possible grade" src={sources["degree.scaleMax"]} need={deg?.scaleMax === undefined}>
          <Num value={deg?.scaleMax} onChange={(v) => sd({ scaleMax: v })} placeholder="4.0" />
        </G>
        <G label="Lowest passing grade" need={deg?.scaleMin === undefined}>
          <Num value={deg?.scaleMin} onChange={(v) => sd({ scaleMin: v })} placeholder="e.g. 2.0" />
        </G>
        <G label="German grade">
          <div className="flex h-[34px] items-center rounded-md bg-mark/40 px-3 font-semibold">{german ?? "—"}</div>
        </G>
      </Section>

      {lt && (
        <p className="mt-6 rounded-lg bg-white px-4 py-3 ring-1 ring-line">
          Language test found: <b>{lt.type.replace("_", " ").toUpperCase()}</b> overall <b>{lt.overall ?? "?"}</b>
          {lt.testDate ? `, taken ${lt.testDate}` : ""}. You can edit it later in your profile.
        </p>
      )}

      <div className="mt-10 flex items-center gap-4">
        <Button
          className="!bg-ink px-6 py-3 text-[15px] text-white"
          onClick={async () => {
            await flush();
            onDone();
          }}
        >
          Looks right, continue
        </Button>
        <span className="text-muted">Saved automatically. You can change anything later.</span>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-[17px] font-bold">{title}</h2>
      <div className="grid grid-cols-1 gap-x-4 gap-y-3 rounded-xl bg-white p-3.5 ring-1 ring-line sm:grid-cols-2 sm:p-5">{children}</div>
    </section>
  );
}

function G({ label, src, need, wide, children }: { label: string; src?: string; need?: boolean; wide?: boolean; children: React.ReactNode }) {
  return (
    <label className={cx("block", wide && "sm:col-span-2")}>
      <span className="mb-1 flex items-center justify-between gap-2 text-[12.5px] font-medium text-muted">
        {label}
        {src && <span className="truncate rounded bg-mark px-1.5 text-[11px] font-semibold text-ink">from {src}</span>}
      </span>
      <div className={cx("rounded-md", src && "[&_input]:!bg-mark/25 [&_select]:!bg-mark/25", need && "[&_input]:!border-ink [&_select]:!border-ink [&_input]:!border-l-4 [&_select]:!border-l-4")}>{children}</div>
    </label>
  );
}

/* ───────── 3. done ───────── */

function DoneStep({ onFinish, compact }: { onFinish: () => void; compact?: boolean }) {
  return (
    <div>
      <h1 className="text-[28px] sm:text-[40px] font-extrabold leading-tight tracking-tight [font-stretch:80%]">You’re set. Open a portal and it fills itself.</h1>
      <ol className="mt-6 space-y-3 text-[14px] sm:text-[16px]">
        <li className="flex gap-3 rounded-xl bg-white p-3.5 ring-1 ring-line sm:gap-4 sm:p-5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-mark font-bold">1</span>
          <span>
            <b>Pin ApplyPilot.</b> Click the puzzle piece in Chrome’s toolbar, then the pin next to ApplyPilot. One click opens it from now on.
          </span>
        </li>
        <li className="flex gap-3 rounded-xl bg-white p-3.5 ring-1 ring-line sm:gap-4 sm:p-5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-mark font-bold">2</span>
          <span>
            <b>Open your university’s application page.</b> On uni-assist and HISinOne portals ApplyPilot fills the form as soon as it opens, and a bar in the corner lets you undo it in one click. On any other portal, open ApplyPilot and press <b>Fill this page</b>.
          </span>
        </li>
        <li className="flex gap-3 rounded-xl bg-white p-3.5 ring-1 ring-line sm:gap-4 sm:p-5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink font-bold text-mark">3</span>
          <span>
            <b>Do the parts that are yours.</b> The security question, declarations and Submit stay with you. Passwords are created for you and Chrome offers to save them to your Google account.
          </span>
        </li>
      </ol>
      <div className="mt-8 flex flex-wrap gap-3">
        <Button className="!bg-mark px-5 py-3 text-[15px] !text-ink" onClick={onFinish}>
          {compact ? "Start using ApplyPilot" : "Done, close this tab"}
        </Button>
        <Button variant="ghost" className="px-5 py-3 text-[15px]" onClick={() => void chrome.tabs.create({ url: "https://my.uni-assist.de/" })}>
          Go to uni-assist
        </Button>
      </div>
    </div>
  );
}

