/**
 * One way to ask an AI, whichever the user picked in Settings:
 *  - ApplyPilot Cloud: through our server (subscription + rate limits checked there).
 *  - Their own key: straight from this browser to the provider. Nothing passes through our server.
 *  - Chrome's built-in model: on the device.
 * Runs in extension pages (side panel), which hold the host permission for the provider.
 */
import { cloudChat, presetFor, type AiSettings, type VaultData } from "@applypilot/core";

export interface AiAsk {
  system: string;
  user: string;
  json?: boolean;
  maxTokens?: number;
  temperature?: number;
}

export type AiAnswer = { ok: true; text: string } | { ok: false; message: string; fix?: "settings" | "cloud" };

const trimSlash = (s: string) => s.replace(/\/+$/, "");

/** Where requests for these settings go (null for Cloud and on-device). */
export function aiEndpointOrigin(ai: AiSettings): string | null {
  const p = presetFor(ai.provider);
  if (ai.provider === "applypilot_cloud" || ai.provider === "chrome_builtin" || ai.provider === "none") return null;
  const base = ai.baseUrl || p.defaultBaseUrl;
  if (!base) return null;
  try {
    return new URL(base).origin;
  } catch {
    return null;
  }
}

const baseOf = (ai: AiSettings) => trimSlash(ai.baseUrl || presetFor(ai.provider).defaultBaseUrl || "");
const granted = new Map<string, boolean>();

/** Check ahead of time (on render) whether the provider's address is already allowed. */
export async function primeAiPermission(ai: AiSettings): Promise<void> {
  const origin = aiEndpointOrigin(ai);
  if (!origin) return;
  const base = baseOf(ai);
  granted.set(base, await chrome.permissions.contains({ origins: [`${base}/*`] }).catch(() => false));
}

/**
 * Ask Chrome for access to the provider's address if it isn't allowed yet. Call it first thing in a
 * click handler: Chrome only shows the prompt during the user's click, so nothing may be awaited before.
 */
export function ensureAiPermission(ai: AiSettings): Promise<boolean> {
  const origin = aiEndpointOrigin(ai);
  if (!origin) return Promise.resolve(true);
  const base = baseOf(ai);
  if (granted.get(base)) return Promise.resolve(true);
  return chrome.permissions
    .request({ origins: [`${origin}/*`] })
    .then((ok) => {
      if (ok) granted.set(base, true);
      return ok;
    })
    .catch(() => false);
}

export function aiReady(d: VaultData): { ready: boolean; why?: string } {
  const ai = d.ai;
  if (ai.provider === "none") return { ready: false, why: "Choose an AI in Settings → AI assist." };
  if (ai.provider === "applypilot_cloud") {
    if (!d.cloud) return { ready: false, why: "Connect ApplyPilot Cloud in Settings first." };
    if (d.cloud.plan === "free") return { ready: false, why: "Your account has no Cloud subscription yet." };
    return { ready: true };
  }
  const p = presetFor(ai.provider);
  if (p.needsKey && !ai.apiKey) return { ready: false, why: "Add your API key in Settings → AI assist." };
  if (needsModel(ai) && !ai.model) return { ready: false, why: "Enter a model name in Settings → AI assist." };
  return { ready: true };
}

export function needsModel(ai: AiSettings): boolean {
  return ai.provider === "openai" || ai.provider === "anthropic" || ai.provider === "openai_compatible" || ai.provider === "ollama";
}

export async function askAi(d: VaultData, q: AiAsk): Promise<AiAnswer> {
  const ready = aiReady(d);
  if (!ready.ready) return { ok: false, message: ready.why!, fix: d.ai.provider === "applypilot_cloud" ? "cloud" : "settings" };
  const ai = d.ai;
  try {
    switch (ai.provider) {
      case "applypilot_cloud": {
        const r = await cloudChat(d.cloud!.token, {
          messages: [
            { role: "system", content: q.system },
            { role: "user", content: q.user },
          ],
          json: q.json,
          maxTokens: q.maxTokens,
          temperature: q.temperature,
        });
        if (r.ok) return { ok: true, text: r.value.content };
        return { ok: false, message: r.message, fix: r.reason === "revoked" || r.reason === "no_subscription" ? "cloud" : undefined };
      }
      case "anthropic":
        return await anthropic(ai, q);
      case "chrome_builtin":
        return await chromeBuiltin(q);
      default:
        return await openAiCompatible(ai, q);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/Failed to fetch|NetworkError|permission/i.test(msg))
      return { ok: false, message: `Couldn't reach the AI provider (${msg}). Check the address in Settings and your connection; Test connection asks Chrome for access if needed.`, fix: "settings" };
    return { ok: false, message: msg };
  }
}

async function openAiCompatible(ai: AiSettings, q: AiAsk): Promise<AiAnswer> {
  const p = presetFor(ai.provider);
  let base = trimSlash(ai.baseUrl || p.defaultBaseUrl || "");
  if (ai.provider === "ollama" && !/\/v1$/.test(base)) base += "/v1";
  const model = ai.model || p.defaultModel;
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(ai.apiKey ? { authorization: `Bearer ${ai.apiKey}` } : {}) },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: q.system },
        { role: "user", content: q.user },
      ],
      max_tokens: q.maxTokens ?? 800,
      temperature: q.temperature ?? 0.3,
      // JSON mode is widely but not universally supported; only ask where it's known to work
      ...(q.json && (ai.provider === "openai" || ai.provider === "deepseek") ? { response_format: { type: "json_object" } } : {}),
    }),
    signal: AbortSignal.timeout(60_000),
  });
  const body = (await res.json().catch(() => ({}))) as { choices?: { message?: { content?: string } }[]; error?: { message?: string } | string };
  if (!res.ok) return { ok: false, message: providerError(res.status, body.error), fix: res.status === 401 || res.status === 404 ? "settings" : undefined };
  return { ok: true, text: body.choices?.[0]?.message?.content ?? "" };
}

async function anthropic(ai: AiSettings, q: AiAsk): Promise<AiAnswer> {
  const base = trimSlash(ai.baseUrl || "https://api.anthropic.com");
  const res = await fetch(`${base}/v1/messages`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": ai.apiKey ?? "",
      "anthropic-version": "2023-06-01",
      // Anthropic requires this to accept calls made directly from a browser with the user's own key
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({
      model: ai.model,
      max_tokens: q.maxTokens ?? 800,
      temperature: q.temperature ?? 0.3,
      system: q.system,
      messages: [{ role: "user", content: q.user }],
    }),
    signal: AbortSignal.timeout(60_000),
  });
  const body = (await res.json().catch(() => ({}))) as { content?: { type: string; text?: string }[]; error?: { message?: string } };
  if (!res.ok) return { ok: false, message: providerError(res.status, body.error), fix: res.status === 401 || res.status === 404 ? "settings" : undefined };
  return { ok: true, text: (body.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("") };
}

interface LanguageModelApi {
  availability(): Promise<"available" | "downloadable" | "downloading" | "unavailable">;
  create(o: { initialPrompts: { role: "system"; content: string }[] }): Promise<{ prompt(t: string): Promise<string>; destroy(): void }>;
}

async function chromeBuiltin(q: AiAsk): Promise<AiAnswer> {
  const LM = (globalThis as unknown as { LanguageModel?: LanguageModelApi }).LanguageModel;
  if (!LM) return { ok: false, message: "Chrome's built-in AI isn't available in this version of Chrome.", fix: "settings" };
  const a = await LM.availability();
  if (a === "unavailable") return { ok: false, message: "Chrome's built-in AI isn't supported on this device.", fix: "settings" };
  const session = await LM.create({ initialPrompts: [{ role: "system", content: q.system }] });
  try {
    const text = await session.prompt(q.json ? `${q.user}\n\nAnswer with JSON only.` : q.user);
    return { ok: true, text };
  } finally {
    session.destroy();
  }
}

function providerError(status: number, err: { message?: string } | string | undefined): string {
  const detail = typeof err === "string" ? err : err?.message;
  if (status === 401 || status === 403) return "The provider rejected the API key. Check it in Settings → AI assist.";
  if (status === 404) return `The provider doesn't know that model or address${detail ? `: ${detail}` : "."}`;
  if (status === 429) return "The provider says you've hit its rate limit or run out of credit.";
  return `The provider answered ${status}${detail ? `: ${detail}` : "."}`;
}
