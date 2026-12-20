import { describe, expect, it, vi } from "vitest";
import { CLOUD, ConnectMessage, cloudChat, connectUrl, fetchMe, VaultData } from "../src";

const TOKEN = "apd_" + "a".repeat(43);
const res = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("cloud client", () => {
  it("builds the connect URL with extension id, state and upgrade flag", () => {
    const u = new URL(connectUrl("abcdefghijklmnopabcdefghijklmnop", "s".repeat(24), { upgrade: true }));
    expect(u.origin).toBe(CLOUD.origin);
    expect(u.pathname).toBe("/connect");
    expect(u.searchParams.get("ext")).toBe("abcdefghijklmnopabcdefghijklmnop");
    expect(u.searchParams.get("next")).toBe("upgrade");
  });

  it("accepts only well-formed connect messages", () => {
    expect(ConnectMessage.safeParse({ type: "applypilot:connect", token: TOKEN, state: "x".repeat(24) }).success).toBe(true);
    expect(ConnectMessage.safeParse({ type: "applypilot:connect", token: "sk-live-123", state: "x".repeat(24) }).success).toBe(false);
    expect(ConnectMessage.safeParse({ type: "other", token: TOKEN, state: "x".repeat(24) }).success).toBe(false);
  });

  it("sends the bearer token and maps server errors", async () => {
    const f = vi.fn(async () => res(200, { email: "a@b.c", plan: "cloud" }));
    const ok = await fetchMe(TOKEN, f as unknown as typeof fetch);
    expect(ok).toMatchObject({ ok: true, value: { plan: "cloud" } });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${CLOUD.origin}/api/v1/me`);
    expect((init.headers as Record<string, string>).authorization).toBe(`Bearer ${TOKEN}`);

    expect(await fetchMe(TOKEN, (async () => res(401, {})) as unknown as typeof fetch)).toMatchObject({ ok: false, reason: "revoked" });
    const chat = (s: number) => cloudChat(TOKEN, { messages: [{ role: "user", content: "hi" }] }, (async () => res(s, { message: "m" })) as unknown as typeof fetch);
    expect(await chat(402)).toMatchObject({ ok: false, reason: "no_subscription" });
    expect(await chat(429)).toMatchObject({ ok: false, reason: "rate_limited", message: "m" });
    expect(
      await fetchMe(TOKEN, (async () => {
        throw new TypeError("offline");
      }) as unknown as typeof fetch),
    ).toMatchObject({ ok: false, reason: "network" });
  });

  it("drops an old license-key record from earlier builds", () => {
    const old = VaultData.parse({ cloud: { key: "AP-1111-2222-3333", activationId: "x", status: "active", checkedAt: "2026-12-19T00:00:00Z" } });
    expect(old.cloud).toBeUndefined();
    const now = VaultData.parse({ cloud: { token: TOKEN, connectedAt: "2026-12-20T00:00:00Z" } });
    expect(now.cloud?.token).toBe(TOKEN);
  });
});
