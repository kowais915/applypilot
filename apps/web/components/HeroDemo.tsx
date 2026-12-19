"use client";

/**
 * Hero demo: a scripted replay of one ApplyPilot run on a fictional HISinOne-style portal.
 * Every step mirrors real product behaviour:
 *  - ApplyPilot fills fields (yellow) and clicks Next itself.
 *  - It never types the password, never ticks terms/declarations, never clicks
 *    "Create account" or "Submit". Those are the user's (blue cursor).
 *  - It stops on the last page and shows the report.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

const W = 1040;
const H = 600;
const LOOP = 24000;

const SCENES = [
  { id: "register", label: "Create account", start: 1800, end: 8000 },
  { id: "personal", label: "Personal details", start: 8000, end: 10600 },
  { id: "studies", label: "Previous studies", start: 10600, end: 13900 },
  { id: "docs", label: "Documents", start: 13900, end: 17300 },
  { id: "review", label: "Review", start: 17300, end: LOOP },
] as const;
type SceneId = (typeof SCENES)[number]["id"] | "intro";

const CAPTIONS: Record<SceneId, string> = {
  intro: "You open the portal and press Fill everything.",
  register: "It fills the registration form and creates a strong password for Chrome to save. The terms box and Create account are yours.",
  personal: "It fills each page and presses Next itself, without asking you anything.",
  studies: "Grades go in with their scale. A guessed answer is flagged for you to check.",
  docs: "The right PDFs go into each slot, compressed when the portal’s size limit needs it.",
  review: "It stops before Submit and shows the report. You tick the declaration and submit.",
};

/* ───────── timeline helpers ───────── */

function typed(value: string, start: number, t: number, dur = 380) {
  if (t < start) return "";
  const p = Math.min(1, (t - start) / dur);
  return value.slice(0, Math.max(1, Math.ceil(value.length * p)));
}
const between = (t: number, a: number, b: number) => t >= a && t < b;

function sceneAt(t: number): SceneId {
  for (const s of SCENES) if (t >= s.start && t < s.end) return s.id;
  return "intro";
}

/* cursor script for the user ("You") */
const USER_PATH: { from: number; to: number; target: string; click?: number }[] = [
  { from: 300, to: 1700, target: "fill-btn", click: 1250 },
  { from: 5200, to: 6550, target: "terms", click: 6300 },
  { from: 6550, to: 7400, target: "create", click: 7050 },
  { from: 19700, to: 20550, target: "decl", click: 20250 },
  { from: 20550, to: 21700, target: "submit", click: 21150 },
];

/* ───────── component ───────── */

export function HeroDemo() {
  const [t, setT] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [visible, setVisible] = useState(true);
  const [reduced, setReduced] = useState(false);
  const playing = visible && !userPaused && !reduced;
  const setPlaying = (fn: (p: boolean) => boolean) => {
    const next = fn(playing);
    setUserPaused(!next);
    if (next) setReduced(false);
  };
  const [scale, setScale] = useState(1);
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);

  // reduced motion → park on the review frame, user can step through
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setReduced(true);
      setT(19000);
    }
  }, []);

  useEffect(() => {
    if (!playing) return;
    let prev = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(now - prev, 200); // don't jump after tab sleeps
      prev = now;
      setT((x) => (x + dt) % LOOP);
    }, 40);
    return () => window.clearInterval(id);
  }, [playing]);

  // pause when off-screen
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(!!e?.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(el.clientWidth / W));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const scene = sceneAt(t);
  const seek = (ms: number) => setT(ms);

  return (
    <figure className="w-full">
      <div ref={wrap} className="relative w-full overflow-hidden rounded-[18px] border border-ink/15 bg-white shadow-[0_1px_0_rgba(21,23,28,0.04),0_40px_80px_-40px_rgba(21,23,28,0.45)]" style={{ height: H * scale }}>
        <div ref={canvas} className="absolute left-0 top-0 origin-top-left" style={{ width: W, height: H, transform: `scale(${scale})` }} aria-hidden>
          <Browser t={t} scene={scene} />
          <UserCursor t={t} canvas={canvas} />
        </div>
      </div>

      <figcaption className="mt-5 grid gap-4 md:grid-cols-[auto_1fr] md:items-center">
        <div className="flex min-w-0 items-center gap-2">
          <button
            onClick={() => setPlaying((p) => !p)}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-ink/20 bg-white text-ink transition hover:border-ink"
            aria-label={playing ? "Pause demo" : "Play demo"}
          >
            {playing ? (
              <svg width="12" height="12" viewBox="0 0 12 12"><rect x="1" y="1" width="3.5" height="10" fill="currentColor" /><rect x="7.5" y="1" width="3.5" height="10" fill="currentColor" /></svg>
            ) : (
              <svg width="12" height="12" viewBox="0 0 12 12"><path d="M2 1l9 5-9 5z" fill="currentColor" /></svg>
            )}
          </button>
          <ol className="-mr-5 flex gap-1 overflow-x-auto pr-5 [scrollbar-width:none] md:mr-0 md:flex-wrap md:pr-0">
            {SCENES.map((s, i) => {
              const done = t >= s.end;
              const active = scene === s.id;
              return (
                <li key={s.id}>
                  <button
                    onClick={() => seek(s.start + 1)}
                    className={`whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-medium transition ${
                      active ? "bg-ink text-white" : done ? "bg-hl/70 text-ink" : "text-muted hover:text-ink"
                    }`}
                  >
                    {i + 1}. {s.label}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
        <p className="text-[15px] text-ink-2 md:text-right" aria-live="polite">
          {CAPTIONS[scene]}
        </p>
      </figcaption>
    </figure>
  );
}

/* ───────── browser + portal ───────── */

function Browser({ t, scene }: { t: number; scene: SceneId }) {
  const url =
    scene === "intro" || scene === "register"
      ? "bewerbung.uni-beispiel.de/qisserver/pages/registration"
      : `bewerbung.uni-beispiel.de/qisserver/pages/application?step=${["personal", "studies", "docs", "review"].indexOf(scene) + 1}`;
  return (
    <div className="flex h-full flex-col bg-[#eef0ec]">
      <div className="flex h-11 items-center gap-3 border-b border-ink/10 bg-[#e6e9e3] px-4">
        <div className="flex gap-1.5">
          <span className="h-3 w-3 rounded-full bg-[#ff5f57]" />
          <span className="h-3 w-3 rounded-full bg-[#febc2e]" />
          <span className="h-3 w-3 rounded-full bg-[#28c840]" />
        </div>
        <div className="flex h-7 flex-1 items-center gap-2 rounded-md bg-white px-3 text-[12.5px] text-muted">
          <svg width="11" height="11" viewBox="0 0 12 12" className="shrink-0"><rect x="2" y="5" width="8" height="6" rx="1" fill="currentColor" /><path d="M4 5V3.5a2 2 0 0 1 4 0V5" stroke="currentColor" fill="none" strokeWidth="1.2" /></svg>
          {url}
        </div>
        <img src="/icon.svg" alt="" className="h-6 w-6 rounded-[5px] ring-2 ring-hl" />
      </div>
      <div className="flex min-h-0 flex-1">
        <Portal t={t} scene={scene} />
        <Panel t={t} scene={scene} />
      </div>
    </div>
  );
}

function Portal({ t, scene }: { t: number; scene: SceneId }) {
  const steps = ["Personal details", "Previous studies", "Documents", "Review"];
  const stepIdx = ["personal", "studies", "docs", "review"].indexOf(scene);
  return (
    <div className="flex min-w-0 flex-1 flex-col bg-white">
      <div className="flex h-12 items-center justify-between border-b border-[#d7dbe3] bg-[#2f343d] px-6 text-white">
        <span className="text-[15px] font-semibold tracking-tight">Universität Beispielstadt · Online application</span>
        <span className="text-[12px] opacity-80">English ▾</span>
      </div>
      {stepIdx >= 0 && (
        <div className="flex gap-1 border-b border-[#e3e6ec] bg-[#f6f7f9] px-6 py-2.5">
          {steps.map((s, i) => (
            <span key={s} className={`rounded px-2.5 py-1 text-[12px] ${i === stepIdx ? "bg-[#2f343d] text-white" : i < stepIdx ? "text-[#2f343d]" : "text-[#9aa0aa]"}`}>
              {i + 1}. {s}
            </span>
          ))}
        </div>
      )}
      <div className="relative min-h-0 flex-1 overflow-hidden px-8 py-6">
        {(scene === "intro" || scene === "register") && <RegisterPage t={t} />}
        {scene === "personal" && <PersonalPage t={t} />}
        {scene === "studies" && <StudiesPage t={t} />}
        {scene === "docs" && <DocsPage t={t} />}
        {scene === "review" && <ReviewPage t={t} />}
      </div>
    </div>
  );
}

function PageTitle({ children }: { children: ReactNode }) {
  return <h3 className="mb-5 text-[20px] font-semibold text-[#1d2433]">{children}</h3>;
}

function F({ label, value, at, t, flag, mono, wide, children, id }: { label: string; value?: string; at?: number; t: number; flag?: "warn"; mono?: boolean; wide?: boolean; children?: ReactNode; id?: string }) {
  const shown = value !== undefined && at !== undefined ? typed(value, at, t) : "";
  const filled = at !== undefined && t >= at;
  return (
    <label className={`block ${wide ? "col-span-2" : ""}`} data-t={id}>
      <span className="mb-1 flex items-center gap-1.5 text-[12px] text-[#5b6372]">
        {label}
        {flag === "warn" && filled && <span className="rounded bg-[#fff1c2] px-1 text-[10.5px] text-[#8a5a00]">⚠ check</span>}
      </span>
      {children ?? (
        <div
          className={`flex h-9 items-center rounded border px-2.5 text-[14px] text-[#1d2433] transition-colors duration-500 ${mono ? "tabular-nums" : ""} ${
            filled ? "border-[#e2c300] bg-[#fff6b8]" : "border-[#cfd4dc] bg-white"
          }`}
        >
          {shown}
        </div>
      )}
    </label>
  );
}

function NextBtn({ t, at, label = "Next" }: { t: number; at: number; label?: string }) {
  const pressed = between(t, at, at + 450);
  return (
    <div className="mt-6 flex items-center justify-end gap-3">
      <span className="rounded border border-[#cfd4dc] px-4 py-2 text-[13px] text-[#9aa0aa]">Back</span>
      <span className={`relative rounded px-5 py-2 text-[13px] font-medium text-white transition ${pressed ? "scale-95 bg-[#1c2027]" : "bg-[#2f343d]"}`}>
        {label}
        {pressed && <BotTag />}
      </span>
    </div>
  );
}

function BotTag() {
  return <span className="absolute -top-7 right-0 whitespace-nowrap rounded-full bg-hl px-2 py-0.5 text-[11px] font-semibold text-ink shadow">ApplyPilot clicked</span>;
}

function Box({ checked, id, label, locked }: { checked: boolean; id: string; label: string; locked?: boolean }) {
  return (
    <div className="flex items-center gap-2.5" data-t={id}>
      <span className={`flex h-[18px] w-[18px] items-center justify-center rounded-[3px] border-2 ${locked && !checked ? "border-pen" : "border-[#8f97a5]"} ${checked ? "border-pen bg-pen" : "bg-white"}`}>
        {checked && <svg width="11" height="11" viewBox="0 0 12 12"><path d="M2 6.5l2.5 2.5L10 3" stroke="white" strokeWidth="2" fill="none" /></svg>}
      </span>
      <span className="text-[13.5px] text-[#1d2433]">{label}</span>
      {locked && !checked && <YouTag />}
    </div>
  );
}

function YouTag({ children = "yours" }: { children?: ReactNode }) {
  return <span className="rounded-full bg-pen/10 px-2 py-0.5 text-[11px] font-semibold text-pen">{children}</span>;
}

function RegisterPage({ t }: { t: number }) {
  const pwDots = t < 4000 ? 0 : 14;
  const termsTicked = t >= 6300;
  const created = t >= 7100;
  return (
    <div>
      <PageTitle>Create applicant account</PageTitle>
      <div className="grid grid-cols-2 gap-x-5 gap-y-3.5">
        <F t={t} label="Salutation" value="Mr" at={2000} />
        <F t={t} label="First name(s)" value="Ali Raza" at={2400} />
        <F t={t} label="Last name" value="Khan" at={2800} />
        <F t={t} label="Date of birth" value="14.03.2001" at={3200} mono />
        <F t={t} label="Email" value="ali.khan@mail.com" at={3600} wide />
        <F t={t} label="Password" id="pw" wide>
          <div className={`flex h-9 items-center gap-2 rounded border px-2.5 transition-colors duration-500 ${pwDots ? "border-[#e2c300] bg-[#fff6b8]" : "border-[#cfd4dc]"}`}>
            <span className="text-[18px] leading-none tracking-[2px] text-[#1d2433]">{"•".repeat(pwDots)}</span>
            {pwDots > 0 && <span className="ml-auto rounded-full bg-hl px-2 py-0.5 text-[11px] font-semibold text-ink">strong password, saved encrypted</span>}
          </div>
        </F>
      </div>
      <div className="mt-4">
        <Box id="terms" checked={termsTicked} label="I accept the terms of use and the privacy policy" locked={t >= 4300} />
      </div>
      <div className="mt-5 flex justify-end">
        <span data-t="create" className={`rounded px-5 py-2 text-[13px] font-medium text-white transition ${between(t, 7050, 7400) ? "scale-95 bg-[#1c2027]" : "bg-[#2f343d]"}`}>
          {created ? "Account created ✓" : "Create account"}
        </span>
      </div>
    </div>
  );
}

function PersonalPage({ t }: { t: number }) {
  return (
    <div>
      <PageTitle>Personal details</PageTitle>
      <div className="grid grid-cols-2 gap-x-5 gap-y-3.5">
        <F t={t} label="Nationality" value="Pakistani" at={8200} />
        <F t={t} label="Place of birth" value="Lahore" at={8500} />
        <F t={t} label="Street and number" value="Canal View Road 12" at={8800} />
        <F t={t} label="Postcode and city" value="54000 Lahore" at={9100} />
        <F t={t} label="Phone" value="+92 300 1234567" at={9400} mono />
        <F t={t} label="Preferred language" value="English" at={9700} />
      </div>
      <NextBtn t={t} at={10100} />
    </div>
  );
}

function StudiesPage({ t }: { t: number }) {
  return (
    <div>
      <PageTitle>Previous studies</PageTitle>
      <div className="grid grid-cols-2 gap-x-5 gap-y-3.5">
        <F t={t} label="University" value="University of the Punjab" at={10800} wide />
        <F t={t} label="Degree" value="BS Computer Science" at={11150} />
        <F t={t} label="Credits" value="136 credit hours" at={11450} />
        <F t={t} label="Final grade" value="3.52" at={11750} mono />
        <F t={t} label="Best possible / lowest passing grade" value="4.00 / 2.00" at={12050} mono />
        <F t={t} label="German grade (if known)" value="1.7" at={12350} mono />
        <F t={t} label="Is this an additional consecutive master’s?" value="No" at={12650} flag="warn" />
      </div>
      <NextBtn t={t} at={13400} />
    </div>
  );
}

const DOCS = [
  { slot: "Degree certificate and transcript", file: "degree_transcript.pdf", note: "merged, 3.4 → 1.8 MB", at: 14100 },
  { slot: "CV", file: "CV_Ali_Khan.pdf", at: 14750 },
  { slot: "Language certificate", file: "IELTS_Academic.pdf", at: 15400 },
  { slot: "Letter of recommendation", file: "LOR_1.pdf", at: 16050 },
];

function DocsPage({ t }: { t: number }) {
  return (
    <div>
      <PageTitle>Documents</PageTitle>
      <p className="-mt-3 mb-4 text-[12.5px] text-[#5b6372]">PDF only, max. 2 MB per file.</p>
      <div className="space-y-2.5">
        {DOCS.map((d) => {
          const p = Math.max(0, Math.min(1, (t - d.at) / 500));
          const done = p >= 1;
          return (
            <div key={d.slot} className={`flex items-center gap-4 rounded border px-4 py-3 transition-colors ${done ? "border-[#e2c300] bg-[#fff6b8]" : "border-dashed border-[#cfd4dc]"}`}>
              <span className="w-[230px] text-[13px] text-[#5b6372]">{d.slot}</span>
              {p > 0 ? (
                <div className="flex flex-1 items-center gap-3">
                  <span className="text-[13.5px] font-medium text-[#1d2433]">📄 {d.file}</span>
                  {d.note && done && <span className="rounded bg-white/70 px-1.5 text-[11px] text-[#5b6372]">{d.note}</span>}
                  {!done && (
                    <span className="h-1.5 flex-1 overflow-hidden rounded bg-[#e3e6ec]">
                      <span className="block h-full bg-[#2f343d]" style={{ width: `${p * 100}%` }} />
                    </span>
                  )}
                  {done && <span className="ml-auto text-[12px] text-[#3d7a3d]">Uploaded</span>}
                </div>
              ) : (
                <span className="text-[13px] text-[#9aa0aa]">Choose file…</span>
              )}
            </div>
          );
        })}
      </div>
      <NextBtn t={t} at={16800} />
    </div>
  );
}

function ReviewPage({ t }: { t: number }) {
  const declTicked = t >= 20250;
  const submitted = t >= 21150;
  const stamp = t >= 17700 && !submitted;
  return (
    <div>
      <PageTitle>Review and submit</PageTitle>
      <div className="grid grid-cols-2 gap-3 rounded border border-[#e3e6ec] bg-[#f6f7f9] p-4 text-[13px] text-[#3b4352]">
        <span>Programme</span>
        <span className="font-medium text-[#1d2433]">M.Sc. Data Science, winter 2027/28</span>
        <span>Applicant</span>
        <span className="font-medium text-[#1d2433]">Ali Raza Khan</span>
        <span>Documents</span>
        <span className="font-medium text-[#1d2433]">4 uploaded</span>
      </div>
      <div className="mt-5">
        <Box id="decl" checked={declTicked} label="I confirm that all information I have given is complete and correct." locked />
      </div>
      <div className="relative mt-10 flex justify-end">
        <span
          data-t="submit"
          className={`rounded px-5 py-2.5 text-[13.5px] font-semibold text-white transition ${submitted ? "bg-[#3d7a3d]" : between(t, 21150, 21500) ? "scale-95 bg-[#1c2027]" : "bg-[#2f343d]"}`}
        >
          {submitted ? "Application submitted ✓" : "Submit application"}
        </span>
        {stamp && (
          <span className="stamp absolute right-[230px] top-[-6px] rotate-[-8deg] rounded-md border-[3px] border-stamp px-3 py-1.5 text-center text-[15px] font-extrabold leading-tight tracking-wide text-stamp [font-stretch:80%]">
            STOPPED BEFORE SUBMIT
            <span className="block text-[10.5px] font-semibold tracking-normal">ApplyPilot never clicks this</span>
          </span>
        )}
      </div>
    </div>
  );
}

/* ───────── side panel ───────── */

function Panel({ t, scene }: { t: number; scene: SceneId }) {
  const waiting = between(t, 4300, 7300);
  const report = t >= 17500;
  const submitted = t >= 21150;
  const runningIdx = SCENES.findIndex((s) => s.id === scene);
  const filledCount = Math.min(31, Math.max(0, Math.floor((Math.min(t, 17300) - 2000) / 360)));

  return (
    <aside className="flex w-[300px] shrink-0 flex-col border-l border-ink/10 bg-[#f7f8f5] p-4 text-ink">
      <div className="mb-4 flex items-center gap-2">
        <img src="/icon.svg" alt="" className="h-6 w-6 rounded-[5px]" />
        <span className="text-[15px] font-bold tracking-tight">ApplyPilot</span>
        <span className="ml-auto text-[11px] text-muted">🔒 local vault</span>
      </div>

      {scene === "intro" ? (
        <div className="space-y-3">
          <div className="rounded-lg border border-ink/10 bg-white p-3">
            <p className="text-[12px] text-muted">This page</p>
            <p className="text-[14px] font-semibold">HISinOne portal detected</p>
            <p className="mt-1 text-[12px] text-muted">Programme: M.Sc. Data Science</p>
          </div>
          <div className="rounded-lg border border-ink/10 bg-white p-3 text-[12.5px]">
            <p className="mb-1.5 font-semibold">Pre-flight</p>
            <p>✓ Profile complete</p>
            <p>✓ 4 of 4 required documents</p>
            <p>✓ No account yet, will register</p>
          </div>
          <button data-t="fill-btn" className={`w-full rounded-lg py-3 text-[15px] font-semibold text-ink transition ${between(t, 1250, 1600) ? "scale-[0.97] bg-hl/80" : "bg-hl"}`}>
            ▶ Fill everything
          </button>
        </div>
      ) : report ? (
        <div className="space-y-3">
          <div className="rounded-lg bg-white p-3 ring-1 ring-ink/10">
            <div className="flex items-center justify-between">
              <p className="text-[14px] font-semibold">Report</p>
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${submitted ? "bg-[#dff0df] text-[#2c6b2c]" : "bg-hl text-ink"}`}>
                {submitted ? "Submitted by you" : "Ready for you"}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-[12.5px]">
              <Stat n="31" label="fields filled" />
              <Stat n="4" label="files attached" />
              <Stat n="1" label="to check" warn />
              <Stat n="2" label="need you" you />
            </div>
          </div>
          <div className="rounded-lg bg-white p-3 text-[12.5px] ring-1 ring-ink/10">
            <p className="mb-1.5 font-semibold">To check</p>
            <p className="flex justify-between gap-2">
              <span>Consecutive master’s? Guessed “No”</span>
              <span className="shrink-0 text-pen underline">Jump</span>
            </p>
          </div>
          <div className="rounded-lg bg-white p-3 text-[12.5px] ring-1 ring-ink/10">
            <p className="mb-1.5 font-semibold">Needs you</p>
            <p className={declOk(t) ? "text-muted line-through" : ""}>☐ Tick the declaration</p>
            <p className={submitted ? "text-muted line-through" : ""}>☐ Press Submit application</p>
            <p>☐ Pay the application fee on the portal</p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <ol className="space-y-1.5 rounded-lg bg-white p-3 text-[13px] ring-1 ring-ink/10">
            {SCENES.map((s, i) => (
              <li key={s.id} className="flex items-center gap-2">
                <span className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] ${i < runningIdx ? "bg-hl text-ink" : i === runningIdx ? "bg-pen text-white" : "bg-ink/10 text-muted"}`}>
                  {i < runningIdx ? "✓" : i + 1}
                </span>
                <span className={i === runningIdx ? "font-semibold" : i < runningIdx ? "" : "text-muted"}>{s.label}</span>
              </li>
            ))}
          </ol>
          {waiting ? (
            <div className="rounded-lg border-2 border-pen bg-pen/[0.06] p-3 text-[12.5px] text-ink">
              <p className="mb-1 font-semibold text-pen">Your turn</p>
              <p>Accept the terms and press Create account. Chrome will offer to save your new password to your Google account.</p>
            </div>
          ) : (
            <div className="rounded-lg bg-white p-3 text-[12.5px] ring-1 ring-ink/10">
              <p className="mb-1 flex justify-between font-semibold">
                <span>Filling…</span>
                <span className="tabular-nums text-muted">{filledCount} fields</span>
              </p>
              <Log t={t} />
            </div>
          )}
        </div>
      )}
    </aside>
  );
}

const declOk = (t: number) => t >= 20250;

function Stat({ n, label, warn, you }: { n: string; label: string; warn?: boolean; you?: boolean }) {
  return (
    <div className={`rounded-md px-2 py-1.5 ${warn ? "bg-[#fff1c2]" : you ? "bg-pen/10" : "bg-[#f1f3ee]"}`}>
      <span className={`block text-[18px] font-bold tabular-nums leading-tight ${you ? "text-pen" : ""}`}>{n}</span>
      <span className="text-[11.5px] text-muted">{label}</span>
    </div>
  );
}

const LOG: [number, string][] = [
  [2000, "✓ Salutation"],
  [2400, "✓ First name(s)"],
  [2800, "✓ Last name"],
  [3200, "✓ Date of birth"],
  [3600, "✓ Email"],
  [4000, "✓ Strong password created"],
  [7400, "✓ Account created by you"],
  [8200, "✓ Nationality, place of birth"],
  [9100, "✓ Address, phone"],
  [10100, "→ Next"],
  [10800, "✓ University, degree"],
  [11750, "✓ Grade 3.52 on 4.00–2.00 scale"],
  [12650, "⚠ Consecutive master’s: guessed No"],
  [13400, "→ Next"],
  [14100, "📎 Degree + transcript, merged"],
  [14750, "📎 CV"],
  [15400, "📎 IELTS"],
  [16050, "📎 LOR 1"],
  [16800, "→ Next"],
];

function Log({ t }: { t: number }) {
  const items = LOG.filter(([at]) => t >= at).slice(-5);
  return (
    <ul className="space-y-1 text-[12.5px] text-ink-2">
      {items.map(([at, s]) => (
        <li key={at} className={s.startsWith("⚠") ? "text-[#8a5a00]" : ""}>
          {s}
        </li>
      ))}
    </ul>
  );
}

/* ───────── user cursor ───────── */

function UserCursor({ t, canvas }: { t: number; canvas: React.RefObject<HTMLDivElement | null> }) {
  const seg = USER_PATH.find((p) => between(t, p.from, p.to));
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const target = seg?.target;

  const measure = useCallback(() => {
    const root = canvas.current;
    if (!root || !target) return;
    const el = root.querySelector<HTMLElement>(`[data-t="${target}"]`);
    if (!el) return;
    const rr = root.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const s = rr.width / W;
    // aim at the left third for inputs/boxes, centre for buttons
    const x = (r.left - rr.left + Math.min(r.width * 0.5, 40)) / s;
    const y = (r.top - rr.top + r.height * 0.6) / s;
    setPos({ x, y });
  }, [canvas, target]);

  useLayoutEffect(() => {
    measure();
  }, [measure, sceneAt(t)]);

  if (!seg || !pos) return null;
  const clicking = seg.click !== undefined && between(t, seg.click, seg.click + 350);
  const enter = t - seg.from < 60;

  return (
    <div
      className="pointer-events-none absolute left-0 top-0 z-20"
      style={{ transform: `translate(${pos.x}px, ${pos.y}px)`, transition: enter ? "none" : "transform 550ms cubic-bezier(.3,.7,.2,1)" }}
    >
      {clicking && <span className="absolute -left-4 -top-4 h-8 w-8 animate-ping rounded-full bg-ink/30" />}
      <svg width="22" height="22" viewBox="0 0 24 24" className="drop-shadow-md">
        <path d="M4 2l16 9.5-7 1.5-3.5 6.5z" fill="#15171c" stroke="white" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
      <span className="absolute left-5 top-5 rounded-full bg-pen px-2 py-0.5 text-[11.5px] font-semibold text-white shadow">You</span>
    </div>
  );
}
