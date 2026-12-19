import { describe, expect, it, vi } from "vitest";
import {
  activateLicense,
  licenseNeedsRecheck,
  licenseUsable,
  looksLikeLicenseKey,
  maskLicenseKey,
  normalizeLicenseKey,
  POLAR,
  validateLicense,
  VaultData,
  type CloudLicense,
} from "../src";

const KEY = "AP-1A2B-3C4D-5E6F";
const res = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("license keys", () => {
  it("normalizes and recognizes pasted keys", () => {
    expect(normalizeLicenseKey(' "ap-1a2b-3c4d-5e6f "\n')).toBe(KEY);
    expect(looksLikeLicenseKey("ap-1a2b-3c4d-5e6f")).toBe(true);
    expect(looksLikeLicenseKey("hello")).toBe(false);
    expect(looksLikeLicenseKey("sk-abc123")).toBe(false);
    expect(maskLicenseKey(KEY)).toBe("AP-1A2B-…-5E6F");
  });

  it("activates against Polar's public endpoint with the org id", async () => {
    const f = vi.fn(async () => res(200, { id: "act-1", license_key: { customer: { email: "a@b.c" }, expires_at: null } }));
    const r = await activateLicense("ap-1a2b-3c4d-5e6f", "Chrome on Mac", f as unknown as typeof fetch);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.license).toMatchObject({ key: KEY, activationId: "act-1", status: "active", email: "a@b.c" });
    }
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${POLAR.api}/activate`);
    expect(JSON.parse(String(init.body))).toEqual({ key: KEY, organization_id: POLAR.organizationId, label: "Chrome on Mac" });
  });

  it("explains unknown keys, full activation slots and network failures", async () => {
    const nf = await activateLicense(KEY, "x", (async () => res(404)) as unknown as typeof fetch);
    expect(nf).toMatchObject({ ok: false, reason: "not_found" });
    const full = await activateLicense(KEY, "x", (async () => res(403)) as unknown as typeof fetch);
    expect(full).toMatchObject({ ok: false, reason: "limit_reached" });
    const net = await activateLicense(KEY, "x", (async () => {
      throw new TypeError("offline");
    }) as unknown as typeof fetch);
    expect(net).toMatchObject({ ok: false, reason: "network" });
  });

  it("validates with the activation id and treats 404 as ended", async () => {
    const lic: CloudLicense = { key: KEY, activationId: "act-1", status: "active", checkedAt: "2026-12-01T00:00:00.000Z" };
    const f = vi.fn(async () => res(200, { status: "granted", expires_at: null }));
    const ok = await validateLicense(lic, f as unknown as typeof fetch);
    expect(ok.ok).toBe(true);
    expect(JSON.parse(String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body)).activation_id).toBe("act-1");
    const ended = await validateLicense(lic, (async () => res(404)) as unknown as typeof fetch);
    expect(ended).toMatchObject({ ok: false, reason: "not_found" });
  });

  it("keeps working through a short outage, then stops", () => {
    const t = Date.parse("2026-12-19T00:00:00.000Z");
    const lic = (checkedAt: string): CloudLicense => ({ key: KEY, activationId: "a", status: "active", checkedAt });
    expect(licenseUsable(lic("2026-12-18T00:00:00.000Z"), t)).toBe(true);
    expect(licenseNeedsRecheck(lic("2026-12-18T12:00:00.000Z"), t)).toBe(false);
    expect(licenseNeedsRecheck(lic("2026-12-17T00:00:00.000Z"), t)).toBe(true);
    expect(licenseUsable(lic("2026-12-01T00:00:00.000Z"), t)).toBe(false);
    expect(licenseUsable({ ...lic("2026-12-18T00:00:00.000Z"), status: "invalid" }, t)).toBe(false);
    expect(licenseUsable(undefined, t)).toBe(false);
  });

  it("old vaults without a license still load", () => {
    expect(VaultData.parse({}).cloud).toBeUndefined();
  });
});
