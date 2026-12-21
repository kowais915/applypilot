/**
 * Background service worker.
 * - Welcome tab on install.
 * - Serves fill jobs to the auto-fill content script (vault opened with the device key: no unlock).
 * - Generates and stores portal passwords (encrypted vault; Chrome offers to save to Google on submit).
 * - Learns from what the user types after a fill, with undo.
 */
import { CLOUD, ConnectMessage, generatePassword, rulesFromText, type VaultData } from "@applypilot/core";
import { detectPortal } from "@/lib/portals";
import { buildJob, type FillJob } from "@/lib/fill/data";
import { mergeReports, REPORT_KEY, type PageFillReport } from "@/lib/fill/report";
import { applyLearning, LEARNED_KEY, undoLearning, type LearnResult } from "@/lib/learn";
import { Vault, vaultMode } from "@/lib/vault/vault";
import { DAAD_ORIGIN, daadToProgramme, parseDaadPage } from "@applypilot/core";
import { z } from "zod";

/** What the DAAD content script may send (it runs on a public website: checked, size-capped). */
const DaadPageMsg = z.object({
  id: z.string().regex(/^\d{1,9}$/),
  url: z.string().url().max(500),
  title: z.string().max(300).optional(),
  subtitle: z.string().max(300).optional(),
  degreeLine: z.string().max(200).optional(),
  pairs: z.array(z.object({ label: z.string().max(200), text: z.string().max(6000), links: z.array(z.string().max(500)).max(20) })).max(120),
});
const EU = new Set(["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE", "IS", "LI", "NO", "CH"]);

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

  /* ── vault access (device-key vault; a legacy passphrase vault is unlocked once in the panel) ── */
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

  async function saveReport(tabId: number, report: PageFillReport, keepLearned = false) {
    await chrome.storage.session.set(keepLearned ? { [REPORT_KEY(tabId)]: report } : { [REPORT_KEY(tabId)]: report, [LEARNED_KEY(tabId)]: [] });
    chrome.runtime.sendMessage({ type: "ap:report-updated", tabId }).catch(() => {});
  }

  /* ── on-demand injection (side panel button, any site) ── */
  const pending = new Map<string, (r: { report?: PageFillReport; error?: string }) => void>();
  async function fillTab(tabId: number, job?: FillJob, merge = false): Promise<{ report?: PageFillReport; error?: string }> {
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
    if (r.report && merge) {
      // a follow-up on the same page (AI match or approved draft): add to the first report
      const prev = (await chrome.storage.session.get(REPORT_KEY(tabId)))[REPORT_KEY(tabId)] as PageFillReport | undefined;
      if (prev && prev.url.split("#")[0] === r.report.url.split("#")[0]) r.report = mergeReports(prev, r.report);
    }
    if (r.report) await saveReport(tabId, r.report, merge);
    return r;
  }

  /* ── ApplyPilot Cloud: the /connect page hands over a device token ── */
  chrome.runtime.onMessageExternal.addListener((msg, sender, sendResponse) => {
    const fromCloud = sender.origin === CLOUD.origin || (sender.url ?? "").startsWith(CLOUD.origin + "/");
    const parsed = ConnectMessage.safeParse(msg);
    if (!fromCloud || !parsed.success) return false;
    (async () => {
      // Only accept a token for a connect flow this extension started (one-time state, 15 minutes).
      const { cloudConnect } = (await chrome.storage.session.get("cloudConnect")) as { cloudConnect?: { state: string; at: number } };
      if (!cloudConnect || cloudConnect.state !== parsed.data.state || Date.now() - cloudConnect.at > 15 * 60_000) return { ok: false, error: "unexpected" };
      await chrome.storage.session.remove("cloudConnect");
      const r = await withVault(async (v, d) => {
        // first time on Cloud with no AI chosen: use Cloud's AI, so it works without a trip to Settings
        const ai = d.ai.provider === "none" ? { ...d.ai, provider: "applypilot_cloud" as const } : d.ai;
        await v.save({ ...d, ai, cloud: { token: parsed.data.token, email: parsed.data.email, connectedAt: new Date().toISOString() } });
        return { ok: true };
      });
      if ("error" in r) return { ok: false, error: r.error };
      changed();
      return { ok: true };
    })()
      .then(sendResponse)
      .catch(() => sendResponse({ ok: false }));
    return true;
  });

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
        fillTab(msg.tabId, msg.job, !!msg.merge).then(sendResponse);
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

      /* ── DAAD International Programmes → Tracker ── */
      case "ap:daad-known":
        withVault(async (_v, d) => {
          const ids = new Set<string>((msg.ids as string[]) ?? []);
          const known: Record<string, string> = {};
          for (const p of d.programmes) if (p.source === "daad" && p.sourceId && ids.has(p.sourceId)) known[p.sourceId] = p.admission ?? "unknown";
          return { known };
        }).then((r) => sendResponse("error" in r ? { known: {} } : r));
        return true;

      case "ap:daad-add": {
        if (!sender.url?.startsWith(DAAD_ORIGIN + "/")) return false; // only the DAAD content script
        const page = DaadPageMsg.safeParse(msg.page);
        if (!page.success) {
          sendResponse({ ok: false, error: "bad_page" });
          return false;
        }
        withVault(async (v, d) => {
          const eu = EU.has(d.profile.personal.nationality ?? "");
          const parsed = parseDaadPage(page.data, new Date().toISOString().slice(0, 10), eu);
          const existing = d.programmes.find((p) => p.source === "daad" && p.sourceId === parsed.sourceId);
          const prog = daadToProgramme(parsed, existing, () => crypto.randomUUID());
          const programmes = existing ? d.programmes.map((p) => (p === existing ? prog : p)) : [...d.programmes, prog];
          await v.save({ ...d, programmes });
          changed();
          return { ok: true as const, status: existing ? ("updated" as const) : ("added" as const), admission: prog.admission ?? "unknown", deadline: prog.deadline };
        }).then((r) => sendResponse("error" in r ? { ok: false, error: r.error } : r));
        return true;
      }

      case "ap:daad-remove":
        if (!sender.url?.startsWith(DAAD_ORIGIN + "/")) return false;
        withVault(async (v, d) => {
          const programmes = d.programmes.filter((p) => !(p.source === "daad" && p.sourceId === msg.id));
          if (programmes.length !== d.programmes.length) {
            await v.save({ ...d, programmes });
            changed();
          }
          return { ok: true };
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
