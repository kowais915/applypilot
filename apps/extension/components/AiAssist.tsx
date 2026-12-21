import { useEffect, useState } from "react";
import { buildDraftPrompt, buildMatchPrompt, cleanLabel, fitToLimit, parseMatchReply, type VaultData } from "@applypilot/core";
import { aiReady, askAi, ensureAiPermission, primeAiPermission } from "@/lib/ai";
import { startConnect, upgrade } from "@/lib/cloudui";
import { useData } from "@/lib/store";
import { buildJob, EXTRA_NAMES, FIELD_NAMES } from "@/lib/fill/data";
import type { OpenField, PageFillReport } from "@/lib/fill/report";
import { Button, Card } from "./ui";
import { German } from "./German";

const clean = cleanLabel;

/** AI help for what the rules couldn't do on this page: match leftover fields, draft long answers. */
export function AiAssist({ data, tabId, report, onReport, goSettings }: { data: VaultData; tabId: number; report: PageFillReport; onReport: (r: PageFillReport) => void; goSettings: () => void }) {
  const open = report.open ?? [];
  const [tried, setTried] = useState<string[]>([]);
  // fields the AI already looked at and left alone stay with the user; don't offer them again
  const matchable = open.filter((o) => o.kind !== "long" && !tried.includes(o.norm));
  const long = open.filter((o) => o.kind === "long");
  const ready = aiReady(data);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [drafting, setDrafting] = useState<OpenField | null>(null);
  useEffect(() => void primeAiPermission(data.ai), [data.ai.provider, data.ai.baseUrl]);

  if (!matchable.length && !long.length) return null;

  async function match() {
    setMsg(null);
    // first thing in the click: Chrome only shows the permission prompt during a user gesture
    if (!(await ensureAiPermission(data.ai))) return setMsg("ApplyPilot needs permission to reach your AI provider.");
    setBusy(true);
    try {
      const job = buildJob(data);
      const names: Record<string, string> = { ...FIELD_NAMES, ...EXTRA_NAMES };
      const keys = Object.keys({ ...job.values, ...job.extra }).filter((k) => names[k]).map((k) => ({ key: k, name: names[k]! }));
      if (!keys.length) return setMsg("Your profile is empty, so there's nothing to match yet.");
      const prompt = buildMatchPrompt(matchable, keys);
      const r = await askAi(data, { ...prompt, json: true, maxTokens: 700, temperature: 0 });
      if (!r.ok) return setMsg(r.message);
      const map = parseMatchReply(r.text, matchable.length, new Set(keys.map((k) => k.key)));
      setTried((t) => [...t, ...matchable.map((m) => m.norm)]);
      if (!map.size) return setMsg("The AI didn't find a confident match for these fields. They stay for you.");
      job.aiMap = [...map].map(([i, key]) => ({ norm: matchable[i]!.norm, key }));
      const res = await chrome.runtime.sendMessage({ type: "ap:fill-tab", tabId, job, merge: true });
      if (res?.report) {
        onReport(res.report);
        const n = (res.report as PageFillReport).filled.filter((f) => f.key === "ai").length;
        setMsg(n ? `Filled ${n} more. They're marked in yellow; check them before you continue.` : "Matched, but the page didn't accept the values.");
      } else setMsg(res?.error ? `Couldn't fill (${res.error}).` : "Couldn't fill.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="AI help on this page">
      {!ready.ready && <AiGate data={data} why={ready.why ?? ""} goSettings={goSettings} />}
      {matchable.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[12px]">
            {matchable.length} field{matchable.length === 1 ? "" : "s"} ApplyPilot didn&apos;t recognise. The AI sees only the field names, never your answers.
          </p>
          <Button disabled={!ready.ready || busy || !data.ai.useForFieldMapping} onClick={() => void match()}>
            {busy ? "Matching…" : `Match ${matchable.length} with AI`}
          </Button>
          {!data.ai.useForFieldMapping && ready.ready && <p className="text-[11px] text-muted">Field matching is turned off in Settings.</p>}
        </div>
      )}
      {long.length > 0 && (
        <div className="space-y-1.5 border-t border-line pt-2.5">
          <p className="text-[12px] font-semibold">Long answers</p>
          {long.map((f) => (
            <div key={f.norm} className="flex items-start justify-between gap-2 text-[12.5px]">
              <German className="min-w-0" text={clean(f.label)} />
              <button
                className="shrink-0 font-semibold underline disabled:opacity-40"
                disabled={!ready.ready || !data.ai.useForDrafting}
                onClick={() => setDrafting(f)}
              >
                Draft
              </button>
            </div>
          ))}
          {!data.ai.useForDrafting && <p className="text-[11px] text-muted">Drafting is off. Turn it on in Settings → AI assist.</p>}
        </div>
      )}
      {msg && <p className="text-[12px]">{msg}</p>}
      {drafting && <Drafter data={data} tabId={tabId} field={drafting} onClose={() => setDrafting(null)} onReport={onReport} />}
    </Card>
  );
}

/** Where AI isn't set up yet: the moment to offer Cloud (or the free own-key route). */
function AiGate({ data, why, goSettings }: { data: VaultData; why: string; goSettings: () => void }) {
  const [, update] = useData();
  const p = data.ai.provider;
  const connected = !!data.cloud;
  if (p !== "none" && p !== "applypilot_cloud")
    return (
      <p className="text-[12px] text-muted">
        {why}{" "}
        <button className="font-semibold underline" onClick={goSettings}>
          Settings
        </button>
      </p>
    );
  if (connected && data.cloud?.plan === "cloud")
    return (
      <Button onClick={() => update((d) => ({ ...d, ai: { ...d.ai, provider: "applypilot_cloud" } }))}>Turn on Cloud AI</Button>
    );
  return (
    <div className="space-y-2 rounded-lg bg-mark/30 p-2.5">
      <p className="text-[13px] font-semibold">Let AI fill the rest and draft your answers</p>
      <p className="text-[12px]">ApplyPilot Cloud, $1.99 a month. Or use your own AI key for free.</p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <Button onClick={() => upgrade(connected)}>{connected ? "Upgrade" : "Get Cloud"}</Button>
        {!connected && (
          <button className="text-[12px] font-semibold underline" onClick={() => void startConnect(false)}>
            Sign in
          </button>
        )}
        <button className="text-[12px] underline" onClick={goSettings}>
          Use my own key
        </button>
      </div>
    </div>
  );
}

function guessLanguage(label: string): "en" | "de" {
  return /\b(warum|bitte|beschreiben|motivation(sschreiben)?|ihre|sie|studiengang|begründen|zeichen)\b/i.test(label) ? "de" : "en";
}

function Drafter({ data, tabId, field, onClose, onReport }: { data: VaultData; tabId: number; field: OpenField; onClose: () => void; onReport: (r: PageFillReport) => void }) {
  const p = data.profile;
  const deg = [...p.degrees].sort((a, b) => (a.graduationDate ?? "").localeCompare(b.graduationDate ?? "")).at(-1);
  const test = p.languageTests[0];
  const options = {
    degree: deg
      ? [
          [deg.degreeType ?? "Degree", deg.subject && `in ${deg.subject}`, deg.institution && `at ${deg.institution}`, deg.country && `(${deg.country})`].filter(Boolean).join(" "),
          deg.grade !== undefined && `final grade ${deg.grade}${deg.scaleMax !== undefined ? ` (scale ${deg.scaleMin ?? "?"} to ${deg.scaleMax})` : ""}`,
          deg.graduationDate && `graduated ${deg.graduationDate.slice(0, 7)}`,
        ]
          .filter(Boolean)
          .join(", ")
      : "",
    test: test ? `${test.type.replace(/_/g, " ")}${test.overall ? `: ${test.overall}` : ""}` : "",
    work: p.work.map((w) => [w.role, w.employer && `at ${w.employer}`, w.description].filter(Boolean).join(" ")).filter(Boolean).join("; "),
  };
  const [share, setShare] = useState({ degree: !!options.degree, test: false, work: !!options.work });
  const [programmeId, setProgrammeId] = useState(data.programmes[0]?.id ?? "");
  const [lang, setLang] = useState<"en" | "de">(guessLanguage(field.label));
  const [notes, setNotes] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function write() {
    setMsg(null);
    if (!(await ensureAiPermission(data.ai))) return setMsg("ApplyPilot needs permission to reach your AI provider.");
    setBusy(true);
    const prog = data.programmes.find((x) => x.id === programmeId);
    const context = [share.degree && options.degree, share.test && options.test && `Language test: ${options.test}`, share.work && options.work && `Work: ${options.work}`].filter(Boolean) as string[];
    const prompt = buildDraftPrompt({ question: field.label, maxChars: field.maxLength, language: lang, programme: prog?.name, university: prog?.university, context, notes });
    const maxTokens = Math.min(1500, Math.ceil((field.maxLength ?? 2000) / 3) + 100);
    const r = await askAi(data, { ...prompt, maxTokens, temperature: 0.6 });
    setBusy(false);
    if (!r.ok) return setMsg(r.message);
    setText(fitToLimit(r.text, field.maxLength));
  }

  async function insert() {
    setBusy(true);
    const job = { ...buildJob(data), direct: [{ norm: field.norm, value: fitToLimit(text, field.maxLength) }] };
    const res = await chrome.runtime.sendMessage({ type: "ap:fill-tab", tabId, job, merge: true });
    setBusy(false);
    if (res?.report) {
      onReport(res.report);
      onClose();
    } else setMsg(res?.error ? `Couldn't put it into the page (${res.error}).` : "Couldn't put it into the page.");
  }

  return (
    <div className="space-y-2 rounded-lg border border-line p-2.5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[12.5px] font-semibold"><German text={clean(field.label)} /></p>
        <button className="text-[12px] underline" onClick={onClose}>
          Close
        </button>
      </div>
      {!text ? (
        <>
          <p className="text-[11px] text-muted">Only what you tick is sent to the AI.</p>
          {options.degree && (
            <label className="flex gap-2 text-[12px]">
              <input type="checkbox" checked={share.degree} onChange={(e) => setShare({ ...share, degree: e.target.checked })} /> My latest degree
            </label>
          )}
          {options.test && (
            <label className="flex gap-2 text-[12px]">
              <input type="checkbox" checked={share.test} onChange={(e) => setShare({ ...share, test: e.target.checked })} /> My language test
            </label>
          )}
          {options.work && (
            <label className="flex gap-2 text-[12px]">
              <input type="checkbox" checked={share.work} onChange={(e) => setShare({ ...share, work: e.target.checked })} /> My work experience
            </label>
          )}
          {data.programmes.length > 0 && (
            <select value={programmeId} onChange={(e) => setProgrammeId(e.target.value)}>
              <option value="">No specific programme</option>
              {data.programmes.map((pr) => (
                <option key={pr.id} value={pr.id}>
                  {pr.name}, {pr.university}
                </option>
              ))}
            </select>
          )}
          <select value={lang} onChange={(e) => setLang(e.target.value as "en" | "de")}>
            <option value="en">Write in English</option>
            <option value="de">Write in German</option>
          </select>
          <textarea rows={3} placeholder="Anything to mention? (optional) e.g. my thesis on traffic prediction" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <Button disabled={busy} onClick={() => void write()}>
            {busy ? "Writing…" : "Write a draft"}
          </Button>
        </>
      ) : (
        <>
          <textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} />
          <p className="text-[11px] text-muted">
            {text.length}
            {field.maxLength ? ` / ${field.maxLength}` : ""} characters. Edit it until it sounds like you, and fill any [brackets].
          </p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy || !text.trim() || /\[[^\]]+\]/.test(text)} onClick={() => void insert()}>
              Put into the page
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => void write()}>
              Try again
            </Button>
          </div>
          {/\[[^\]]+\]/.test(text) && <p className="text-[11px] text-warn">Fill the [brackets] first.</p>}
        </>
      )}
      {msg && <p className="text-[12px]">{msg}</p>}
    </div>
  );
}
