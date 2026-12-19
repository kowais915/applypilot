/**
 * Background service worker.
 * - Welcome tab on install.
 * - Serves fill jobs to the auto-fill content script (vault opened with the device key: no unlock).
 * - Generates and stores portal passwords (encrypted vault; Chrome offers to save to Google on submit).
 * - Learns from what the user types after a fill, with undo.
 */
import { generatePassword, rulesFromText, type VaultData } from "@applypilot/core";
import { detectPortal } from "@/lib/portals";
import { buildJob, type FillJob } from "@/lib/fill/data";
import { REPORT_KEY, type PageFillReport } from "@/lib/fill/report";
import { applyLearning, LEARNED_KEY, undoLearning, type LearnResult } from "@/lib/learn";
import { Vault, vaultMode } from "@/lib/vault/vault";

export default defineBackground(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);
  chrome.storage.session.setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" }).catch(() => {});

  // First run: no tab pops up. A yellow badge on the toolbar icon says "open me";
  // the side panel then starts with setup.
  chrome.runtime.onInstalled.addListener(({ reason }) => {
    if (reason !== "install") return;
    void chrome.action.setBadgeText({ text: "NEW" });
    void chrome.action.setBadgeBackgroundColor({ color: "#ffd400" });
    void chrome.action.setBadgeTextColor?.({ color: "#15171c" });
  });

  /* ── vault access (device mode only; with a passphrase lock the panel does the work) ── */
  let queue: Promise<unknown> = Promise.resolve();
  /** Serialise read-modify-write so two quick learn events can't overwrite each other. */
  function withVault<T>(fn: (v: Vault, d: VaultData) => Promise<T>): Promise<T | { error: "locked" }> {
    const run = queue.then(async () => {
      if ((await vaultMode()) !== "device") return { error: "locked" as const };
      const v = await Vault.openDevice();
      return fn(v, await v.load());
    });
    queue = run.catch(() => {});
    return run;
  }
  const changed = () => chrome.runtime.sendMessage({ type: "ap:vault-changed" }).catch(() => {});

  async function saveReport(tabId: number, report: PageFillReport) {
    await chrome.storage.session.set({ [REPORT_KEY(tabId)]: report, [LEARNED_KEY(tabId)]: [] });
    chrome.runtime.sendMessage({ type: "ap:report-updated", tabId }).catch(() => {});
  }

  /* ── on-demand injection (side panel button, any site) ── */
  const pending = new Map<string, (r: { report?: PageFillReport; error?: string }) => void>();
  async function fillTab(tabId: number, job?: FillJob): Promise<{ report?: PageFillReport; error?: string }> {
    const j = job ?? (await withVault(async (_v, d) => buildJob(d)));
    if (!j || "error" in j) return { error: "locked" };
    const runId = crypto.randomUUID();
    const result = new Promise<{ report?: PageFillReport; error?: string }>((resolve) => {
      pending.set(runId, resolve);
      setTimeout(() => pending.has(runId) && (pending.delete(runId), resolve({ error: "timeout" })), 30_000);
    });
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        func: (run) => {
          (globalThis as unknown as { __apFill: unknown }).__apFill = run;
        },
        args: [{ job: j, runId }],
      });
      await chrome.scripting.executeScript({ target: { tabId }, files: ["/filler.js"] });
    } catch (e) {
      pending.delete(runId);
      return { error: String(e) };
    }
    const r = await result;
    if (r.report) await saveReport(tabId, r.report);
    return r;
  }

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    const tabId = sender.tab?.id;
    switch (msg?.type) {
      case "ap:active-tab":
        chrome.tabs.query({ active: true, lastFocusedWindow: true }).then(([tab]) => {
          sendResponse({ url: tab?.url ?? null, tabId: tab?.id ?? null, portal: detectPortal(tab?.url ?? "") });
        });
        return true;

      case "ap:get-job": // auto-fill content script
        withVault(async (_v, d) => ({ job: buildJob(d), hasProfile: !!(d.profile.personal.lastName || d.profile.personal.email) })).then(sendResponse);
        return true;

      case "ap:report":
        if (tabId !== undefined) void saveReport(tabId, msg.report);
        return false;

      case "ap:open-panel":
        if (tabId !== undefined) chrome.sidePanel.open({ tabId }).catch(() => {});
        return false;

      case "ap:fill-report": {
        const done = pending.get(msg.runId);
        if (done) {
          pending.delete(msg.runId);
          done({ report: msg.report, error: msg.error });
        }
        return false;
      }

      case "ap:fill-tab":
        fillTab(msg.tabId, msg.job).then(sendResponse);
        return true;

      case "ap:password": {
        const host: string = msg.host;
        withVault(async (v, d) => {
          const acc = d.accounts.find((a) => a.portal === host && a.password);
          if (acc) return { password: acc.password };
          if (msg.mode !== "new") return { error: "none" };
          const password = generatePassword(rulesFromText(msg.hint ?? ""));
          const next: VaultData = {
            ...d,
            accounts: [
              ...d.accounts.filter((a) => a.portal !== host),
              {
                ...(d.accounts.find((a) => a.portal === host) ?? { id: crypto.randomUUID() }),
                portal: host,
                email: d.profile.personal.email,
                password,
                passwordGenerated: true,
                createdAt: new Date().toISOString().slice(0, 10),
              },
            ],
          };
          await v.save(next);
          changed();
          return { password };
        }).then(sendResponse);
        return true;
      }

      case "ap:password-set":
        withVault(async (v, d) => {
          const acc = d.accounts.find((a) => a.portal === msg.host);
          const accounts = acc
            ? d.accounts.map((a) => (a === acc ? { ...a, password: msg.password, passwordGenerated: false } : a))
            : [...d.accounts, { id: crypto.randomUUID(), portal: msg.host, email: d.profile.personal.email, password: msg.password, passwordGenerated: false, createdAt: new Date().toISOString().slice(0, 10) }];
          await v.save({ ...d, accounts });
          changed();
          return { ok: true };
        });
        return false;

      case "ap:learn":
        withVault(async (v, d) => {
          const { data, result } = applyLearning(d, msg.event);
          if (!result) return { result: null };
          await v.save(data);
          changed();
          if (tabId !== undefined) {
            const k = LEARNED_KEY(tabId);
            const cur = ((await chrome.storage.session.get(k))[k] as LearnResult[] | undefined) ?? [];
            await chrome.storage.session.set({ [k]: [...cur.filter((x) => x.label !== result.label), result] });
            chrome.runtime.sendMessage({ type: "ap:report-updated", tabId }).catch(() => {});
          }
          return { result };
        }).then(sendResponse);
        return true;

      case "ap:undo-learn":
        withVault(async (v, d) => {
          const tab = msg.tabId ?? tabId;
          if (tab === undefined) return { ok: false };
          const k = LEARNED_KEY(tab);
          const cur = ((await chrome.storage.session.get(k))[k] as LearnResult[] | undefined) ?? [];
          const r = cur.find((x) => x.id === msg.id);
          if (!r) return { ok: false };
          await v.save(undoLearning(d, r));
          await chrome.storage.session.set({ [k]: cur.filter((x) => x.id !== msg.id) });
          changed();
          chrome.runtime.sendMessage({ type: "ap:report-updated", tabId: tab }).catch(() => {});
          return { ok: true };
        }).then(sendResponse);
        return true;
    }
    return false;
  });
});
