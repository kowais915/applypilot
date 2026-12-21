import { useCallback, useEffect, useState } from "react";
import { useData, useStore } from "@/lib/store";
import type { PortalInfo } from "@/lib/portals";
import { buildJob } from "@/lib/fill/data";
import { LEARNED_KEY, type LearnResult } from "@/lib/learn";
import { REPORT_KEY, type PageFillReport } from "@/lib/fill/report";
import { AiAssist } from "./AiAssist";
import { Button, Card, cx } from "./ui";
import { German } from "./German";

interface ActiveTab {
  url: string | null;
  tabId: number | null;
  portal: PortalInfo;
}

const REASON: Record<PageFillReport["needsYou"][number]["reason"], string> = {
  password: "Password: type it yourself or use your password manager",
  captcha: "Security question: answer it yourself",
  declaration: "Declaration: read it and tick it yourself",
  external_login: "Login for another service: only if you use it",
  file: "File upload",
};

export function ThisPage({ goTo }: { goTo: (tab: "profile" | "documents" | "settings") => void }) {
  const [data] = useData();
  const store = useStore();
  const [tab, setTab] = useState<ActiveTab | null>(null);
  const [report, setReport] = useState<PageFillReport | null>(null);
  const [learned, setLearned] = useState<LearnResult[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const t: ActiveTab = await chrome.runtime.sendMessage({ type: "ap:active-tab" });
    setTab(t);
    if (t?.tabId != null) {
      const k = REPORT_KEY(t.tabId);
      const lk = LEARNED_KEY(t.tabId);
      const got = await chrome.storage.session.get([k, lk]);
      const r = got[k] as PageFillReport | undefined;
      setReport(r && r.url.split("#")[0] === (t.url ?? "").split("#")[0] ? r : null);
      setLearned((got[lk] as LearnResult[] | undefined) ?? []);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onAct = () => void refresh();
    const onUpd = (_: number, info: chrome.tabs.OnUpdatedInfo) => info.status === "complete" && void refresh();
    const onMsg = (m: { type?: string }) => m?.type === "ap:report-updated" && void refresh();
    chrome.tabs.onActivated.addListener(onAct);
    chrome.tabs.onUpdated.addListener(onUpd);
    chrome.runtime.onMessage.addListener(onMsg);
    return () => {
      chrome.tabs.onActivated.removeListener(onAct);
      chrome.tabs.onUpdated.removeListener(onUpd);
      chrome.runtime.onMessage.removeListener(onMsg);
    };
  }, [refresh]);

  async function fill() {
    if (!tab?.tabId || !tab.url) return;
    setErr(null);
    // Ask for access to this site if it's not a built-in portal (one click, remembered by Chrome)
    const origin = new URL(tab.url).origin + "/*";
    if (!(await chrome.permissions.contains({ origins: [origin] }))) {
      const ok = await chrome.permissions.request({ origins: [origin] }).catch(() => false);
      if (!ok) return setErr("ApplyPilot needs access to this site to fill it.");
    }
    setBusy(true);
    await store.flush();
    const res = await chrome.runtime.sendMessage({ type: "ap:fill-tab", tabId: tab.tabId, job: buildJob(data) });
    setBusy(false);
    if (res?.error) setErr(res.error === "timeout" ? "The page didn't respond. Reload it and try again." : `Couldn't fill this page (${res.error}).`);
    else if (res?.report) setReport(res.report);
  }

  async function undoPage() {
    if (!tab?.tabId) return;
    await chrome.scripting
      .executeScript({ target: { tabId: tab.tabId }, func: () => (globalThis as unknown as { __apUndo?: () => number }).__apUndo?.() ?? 0 })
      .catch(() => {});
    await chrome.storage.session.remove(REPORT_KEY(tab.tabId));
    setReport(null);
  }

  async function undoLearn(id: string) {
    await chrome.runtime.sendMessage({ type: "ap:undo-learn", id, tabId: tab?.tabId });
    void refresh();
  }

  const p = data.profile.personal;
  const labels = new Set(data.documents.map((d) => d.label));
  const checks: [string, boolean, "profile" | "documents"][] = [
    ["Name, date of birth, nationality", !!(p.firstNames && p.lastName && p.dateOfBirth && p.nationality), "profile"],
    ["Email and address", !!(p.email && p.address.city && p.address.street), "profile"],
    ["Degree with grade scale", data.profile.degrees.some((d) => d.grade !== undefined && d.scaleMax !== undefined && d.scaleMin !== undefined), "profile"],
    ["Language test", data.profile.languageTests.length > 0, "profile"],
    ["Degree and transcript PDFs", (labels.has("degree") && labels.has("transcript")) || labels.has("degree_transcript_merged"), "documents"],
    ["CV", labels.has("cv"), "documents"],
  ];
  const ready = checks.filter((c) => c[1]).length;
  const canFill = !!tab && tab.portal.id !== "none";

  return (
    <div className="space-y-3">
      <Card title="This page">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="font-semibold">{tab?.portal.name ?? "…"}</p>
            <p className="truncate text-[11px] text-muted">{tab?.portal.host || "Open a university portal in this tab"}</p>
          </div>
        </div>
        <Button className="w-full !bg-mark py-2.5 text-[14px] !text-ink hover:!bg-[#f0c800]" disabled={!canFill || busy} onClick={() => void fill()}>
          {busy ? "Filling…" : report ? "Fill again" : "Fill this page"}
        </Button>
        <p className="text-center text-[11px] text-muted">Fills what it knows. Never answers security questions, ticks declarations or presses Submit.</p>
        {err && <p className="text-[12px] text-red-700">{err}</p>}
      </Card>

      {report && <ReportView r={report} goProfile={() => goTo("profile")} onUndo={() => void undoPage()} />}
      {report && tab?.tabId != null && <AiAssist data={data} tabId={tab.tabId} report={report} onReport={setReport} goSettings={() => goTo("settings")} />}

      {learned.length > 0 && (
        <Card title="Learned from you on this page">
          {learned.map((l) => (
            <div key={l.id} className="flex items-start justify-between gap-2 text-[12.5px]">
              <span>
                <German className="font-bold" text={l.label.replace(/^\*\s*/, "")} />
                <span className="block text-muted">
                  “{l.saved}” {l.where === "profile" ? "saved to your profile" : "remembered for other portals"}
                </span>
              </span>
              <button className="shrink-0 font-semibold underline" onClick={() => void undoLearn(l.id)}>
                Undo
              </button>
            </div>
          ))}
        </Card>
      )}

      <Card title={`Your profile · ${ready}/${checks.length} ready`}>
        {checks.map(([label, ok, target]) => (
          <button key={label} onClick={() => goTo(target)} className="flex w-full items-center justify-between gap-2 text-left hover:underline">
            <span>{label}</span>
            <span>{ok ? "✅" : "⚠️"}</span>
          </button>
        ))}
      </Card>
    </div>
  );
}

function ReportView({ r, goProfile, onUndo }: { r: PageFillReport; goProfile: () => void; onUndo: () => void }) {
  return (
    <Card
      title={r.auto ? "Filled automatically" : "Report"}
      actions={
        <button className="text-[12px] font-semibold underline" onClick={onUndo}>
          Undo all
        </button>
      }
    >
      <div className="grid grid-cols-3 gap-1.5 text-center">
        <Stat n={r.filled.length} label="filled" tone="hl" />
        <Stat n={r.needsYou.length} label="yours" tone="ink" />
        <Stat n={r.missing.length + r.failed.length} label="missing" tone="line" />
      </div>
      {r.needsYou.length > 0 && (
        <List title="Your turn">
          {r.needsYou.map((n) => (
            <li key={n.label}>
              <German className="font-bold" text={n.label.replace(/^\*\s*/, "")} />
              <span className="block text-muted">{REASON[n.reason]}</span>
            </li>
          ))}
        </List>
      )}
      {(r.missing.length > 0 || r.failed.length > 0) && (
        <List title="Not in your profile yet">
          {r.missing.map((m) => (
            <li key={m.label}><German text={m.label.replace(/^\*\s*/, "")} /></li>
          ))}
          {r.failed.map((m) => (
            <li key={m.label}><German text={m.label.replace(/^\*\s*/, "")} /> <span className="text-muted">(no matching option)</span></li>
          ))}
          <li>
            <button className="font-semibold underline" onClick={goProfile}>
              Add to profile
            </button>
          </li>
        </List>
      )}
      {r.unknown.length > 0 && (
        <List title="Check these">
          {r.unknown.map((u) => (
            <li key={u.label}><German text={u.label.replace(/^\*\s*/, "")} /></li>
          ))}
        </List>
      )}
      <details>
        <summary className="cursor-pointer text-[12px] text-muted">Filled ({r.filled.length})</summary>
        <ul className="mt-1.5 space-y-1 text-[12px]">
          {r.filled.map((f) => (
            <li key={f.label} className="flex justify-between gap-2">
              <German className="min-w-0" text={f.label.replace(/^\*\s*/, "")} />
              <span className="shrink-0 font-medium">{f.value}</span>
            </li>
          ))}
        </ul>
      </details>
    </Card>
  );
}

function Stat({ n, label, tone }: { n: number; label: string; tone: "hl" | "ink" | "line" }) {
  return (
    <div className={cx("rounded-md py-1.5", tone === "hl" && "bg-mark", tone === "ink" && "bg-ink text-mark", tone === "line" && "bg-line/60")}>
      <span className="block text-[18px] font-bold leading-tight">{n}</span>
      <span className="text-[11px]">{label}</span>
    </div>
  );
}

function List({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1 text-[12px] font-semibold">{title}</p>
      <ul className="space-y-1.5 text-[12.5px]">{children}</ul>
    </div>
  );
}
