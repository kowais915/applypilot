/**
 * Injected on demand (side panel "Fill this page", or portals outside the built-in list).
 * The background sets globalThis.__apFill first; we fill and send the report back.
 */
import { fillPage } from "@/lib/fill/page";
import type { FillJob } from "@/lib/fill/data";

export default defineUnlistedScript(async () => {
  const g = globalThis as unknown as { __apFill?: { job: FillJob; runId: string }; __apBusy?: boolean };
  const run = g.__apFill;
  if (!run || g.__apBusy) return;
  g.__apBusy = true;
  try {
    const report = await fillPage(run.job);
    await chrome.runtime.sendMessage({ type: "ap:fill-report", runId: run.runId, report });
  } catch (e) {
    await chrome.runtime.sendMessage({ type: "ap:fill-report", runId: run.runId, error: String(e) });
  } finally {
    g.__apBusy = false;
    delete g.__apFill;
  }
});
