/**
 * Runs on known application portals. When the page is a form ApplyPilot understands, it fills it
 * straight away (no clicks needed) and shows a small bar with one-click Undo.
 * Auto-fill can be switched off in Settings; then the bar offers "Fill" instead.
 */
import { detectForm, fillPage, onLearned, undoFill } from "@/lib/fill/page";
import type { FillJob } from "@/lib/fill/data";
import type { PageFillReport } from "@/lib/fill/report";
import type { LearnResult } from "@/lib/learn";

export default defineContentScript({
  matches: ["https://*/qisserver/*", "https://my.uni-assist.de/*"],
  runAt: "document_idle",
  async main() {
    if (window.top !== window) return;

    /* ── the bar (closed shadow DOM: the page can't read or click it) ── */
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;right:20px;bottom:20px;z-index:2147483646;display:none";
    const root = host.attachShadow({ mode: "closed" });
    root.innerHTML = `
      <style>
        .bar{display:flex;align-items:center;gap:8px;background:#15171c;color:#fff;border-radius:999px;padding:7px 7px 7px 10px;
          font:500 13.5px/1.2 system-ui,-apple-system,Segoe UI,sans-serif;box-shadow:0 12px 32px -10px rgba(0,0,0,.5)}
        .dot{width:24px;height:24px;border-radius:7px;background:#ffd400;display:grid;place-items:center;color:#15171c;font-weight:800;font-size:11px;flex:none}
        .msg{padding:0 4px;white-space:nowrap}
        .msg b{font-weight:700}
        button{all:unset;cursor:pointer;border-radius:999px;padding:7px 12px;font:600 13px system-ui,-apple-system,Segoe UI,sans-serif}
        .main{background:#ffd400;color:#15171c}
        .ghost{color:#fff;opacity:.75} .ghost:hover{opacity:1}
        .x{width:22px;height:22px;padding:0;text-align:center;line-height:22px;opacity:.6} .x:hover{opacity:1}
        button:focus-visible{outline:2px solid #ffd400;outline-offset:2px}
        .toast{margin-top:8px;background:#fff;color:#15171c;border-radius:12px;padding:8px 10px 8px 12px;display:none;align-items:center;gap:10px;
          font:500 13px system-ui,-apple-system,Segoe UI,sans-serif;box-shadow:0 8px 24px -8px rgba(0,0,0,.35)}
        .toast button{background:#15171c;color:#fff;padding:5px 10px}
      </style>
      <div class="bar" role="status" aria-live="polite">
        <span class="dot">AP</span><span class="msg" id="msg">ApplyPilot</span>
        <button class="main" id="act">Fill</button>
        <button class="ghost" id="rep">Report</button>
        <button class="x ghost" id="x" aria-label="Hide">×</button>
      </div>
      <div class="toast" id="toast"><span id="tmsg"></span><button id="tundo">Undo</button></div>`;
    document.documentElement.appendChild(host);
    const $ = (id: string) => root.getElementById(id) as HTMLElement;
    const msg = $("msg");
    const act = $("act");
    let mode: "fill" | "undo" | "none" = "fill";
    const show = (html: string, action: typeof mode, label = "") => {
      host.style.display = "block";
      msg.innerHTML = html;
      mode = action;
      act.style.display = action === "none" ? "none" : "";
      act.textContent = label || (action === "undo" ? "Undo" : "Fill");
    };
    $("x").addEventListener("click", () => (host.style.display = "none"));
    $("rep").addEventListener("click", (e) => e.isTrusted && chrome.runtime.sendMessage({ type: "ap:open-panel" }));

    /* ── fill / undo ── */
    let running = false;
    async function fill(auto: boolean) {
      if (running) return;
      running = true;
      show("Filling…", "none");
      const res: { job?: FillJob; hasProfile?: boolean; error?: string } = await chrome.runtime.sendMessage({ type: "ap:get-job" }).catch((e) => ({ error: String(e) }));
      if (res?.error === "locked") {
        show("Unlock ApplyPilot to fill this page", "none");
        running = false;
        return;
      }
      if (!res?.job || !res.hasProfile) {
        show("Set up ApplyPilot to fill this page", "none");
        running = false;
        return;
      }
      const report: PageFillReport = await fillPage(res.job);
      report.auto = auto;
      await chrome.runtime.sendMessage({ type: "ap:report", report }).catch(() => {});
      const yours = report.needsYou.length + report.missing.length;
      if (report.filled.length) show(`<b>Filled ${report.filled.length}</b>${yours ? ` · ${yours} for you` : ""}`, "undo");
      else show("Nothing to fill here", "fill", "Try again");
      running = false;
    }

    act.addEventListener("click", (e) => {
      if (!e.isTrusted) return; // page scripts can't drive the button
      if (mode === "undo") {
        const n = undoFill();
        show(`Removed ${n} filled field${n === 1 ? "" : "s"}`, "fill", "Fill again");
      } else if (mode === "fill") void fill(false);
    });

    /* ── "saved to your profile" toast with undo ── */
    let lastLearn: LearnResult | null = null;
    let toastTimer: ReturnType<typeof setTimeout> | undefined;
    onLearned((r) => {
      lastLearn = r as LearnResult;
      $("tmsg").textContent = `Saved “${lastLearn.label.replace(/^\*\s*/, "").slice(0, 40)}” ${lastLearn.where === "profile" ? "to your profile" : "for next time"}`;
      $("toast").style.display = "flex";
      host.style.display = "block";
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => ($("toast").style.display = "none"), 6000);
    });
    $("tundo").addEventListener("click", async (e) => {
      if (!e.isTrusted || !lastLearn) return;
      await chrome.runtime.sendMessage({ type: "ap:undo-learn", id: lastLearn.id });
      $("toast").style.display = "none";
    });

    /* ── auto-run once per page (and on SPA route changes) ── */
    const { autoFill = true } = (await chrome.storage.local.get("autoFill")) as { autoFill?: boolean };
    const seen = new Set<string>();
    async function maybe() {
      const key = location.pathname + location.search;
      if (seen.has(key)) return;
      await new Promise((r) => setTimeout(r, 500)); // let PrimeFaces / Vue widgets initialise
      if (!detectForm()) return;
      seen.add(key);
      if (autoFill) await fill(true);
      else show("This form can be filled", "fill");
    }
    await maybe();
    let last = location.href;
    setInterval(() => {
      if (location.href !== last) {
        last = location.href;
        void maybe();
      }
    }, 1000);
  },
});
