/**
 * ApplyPilot Cloud client (the server is private; this is just how the extension talks to it).
 *
 * Connecting: the extension opens CLOUD.origin/connect with its ID and a one-time `state`. The user signs
 * in (Clerk); the page mints a device token and hands it to the extension via chrome.runtime.sendMessage
 * (externally_connectable). The extension keeps the token in its encrypted vault and sends it as a bearer
 * token. The server checks the subscription and rate limits on every AI call, so nothing here is trusted
 * for billing.
 */
import { z } from "zod";

export const CLOUD = {
  origin: "https://app.applypilot.owaisbuilds.com",
  priceUsd: "1.99",
} as const;

export const CloudLink = z.object({
  token: z.string().regex(/^apd_[A-Za-z0-9_-]{20,}$/),
  email: z.string().optional(),
  connectedAt: z.string(),
  /** Last plan the server reported; display only. */
  plan: z.enum(["free", "cloud"]).optional(),
  checkedAt: z.string().optional(),
});
export type CloudLink = z.infer<typeof CloudLink>;

/** Older builds stored a Polar license key here; anything without a device token is dropped. */
export const CloudLinkField = z.preprocess(
  (v) => (v && typeof v === "object" && "token" in v ? v : undefined),
  CloudLink.optional(),
);

export function connectUrl(extensionId: string, state: string, opts: { upgrade?: boolean } = {}): string {
  const u = new URL("/connect", CLOUD.origin);
  u.searchParams.set("ext", extensionId);
  u.searchParams.set("state", state);
  if (opts.upgrade) u.searchParams.set("next", "upgrade");
  return u.toString();
}

export const accountUrl = (path: "/account" | "/upgrade" | "/billing" = "/account") => new URL(path, CLOUD.origin).toString();

/** What the extension accepts from the /connect page. */
export const ConnectMessage = z.object({
  type: z.literal("applypilot:connect"),
  token: z.string().regex(/^apd_[A-Za-z0-9_-]{20,}$/),
  state: z.string().min(16),
  email: z.string().optional(),
});
export type ConnectMessage = z.infer<typeof ConnectMessage>;

export interface CloudMe {
  email: string | null;
  plan: "free" | "cloud";
  status: string;
  renewsAt: string | null;
  endsAt: string | null;
  usage: { requests: number; tokens: number };
  limits: { requestsPerDay: number; tokensPerDay: number; requestsPerMinute: number };
}

export type CloudResult<T> =
  | { ok: true; value: T }
  | { ok: false; reason: "revoked" | "no_subscription" | "rate_limited" | "network" | "unexpected"; message: string };

type Fetch = typeof fetch;

async function call<T>(token: string, path: string, init: RequestInit, fetchImpl: Fetch): Promise<CloudResult<T>> {
  let res: Response;
  try {
    res = await fetchImpl(new URL(path, CLOUD.origin).toString(), {
      ...init,
      headers: { ...(init.headers ?? {}), authorization: `Bearer ${token}`, accept: "application/json", ...(init.body ? { "content-type": "application/json" } : {}) },
    });
  } catch {
    return { ok: false, reason: "network", message: "Couldn't reach ApplyPilot Cloud. Check your connection." };
  }
  const body = (await res.json().catch(() => ({}))) as { message?: string } & T;
  if (res.ok) return { ok: true, value: body };
  if (res.status === 401) return { ok: false, reason: "revoked", message: body.message ?? "This browser was disconnected. Connect again." };
  if (res.status === 402) return { ok: false, reason: "no_subscription", message: body.message ?? "AI needs an active ApplyPilot Cloud subscription." };
  if (res.status === 429) return { ok: false, reason: "rate_limited", message: body.message ?? "Daily AI limit reached." };
  return { ok: false, reason: "unexpected", message: body.message ?? `ApplyPilot Cloud answered ${res.status}.` };
}

export const fetchMe = (token: string, fetchImpl: Fetch = fetch) => call<CloudMe>(token, "/api/v1/me", { method: "GET" }, fetchImpl);

export const disconnectCloud = (token: string, fetchImpl: Fetch = fetch) =>
  call<{ ok: true }>(token, "/api/v1/disconnect", { method: "POST" }, fetchImpl);

export interface CloudChatRequest {
  messages: { role: "system" | "user" | "assistant"; content: string }[];
  maxTokens?: number;
  json?: boolean;
  temperature?: number;
}

export const cloudChat = (token: string, req: CloudChatRequest, fetchImpl: Fetch = fetch) =>
  call<{ content: string; usage: { tokens: number } }>(token, "/api/v1/ai/chat", { method: "POST", body: JSON.stringify(req) }, fetchImpl);
