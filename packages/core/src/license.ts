/**
 * ApplyPilot Cloud licensing, via Polar license keys.
 *
 * Buying Cloud on Polar grants a license key (prefix "AP-"). The extension activates the key
 * once per browser and re-checks it now and then. Both calls use Polar's public customer-portal
 * endpoints, which need no secret, so this file is safe to ship in the open-source extension.
 * The cloud AI proxy (private repo) validates the same key + activation id on its side before
 * spending any AI credits, so a patched extension gains nothing.
 *
 * When a subscription ends, Polar revokes the key and validation starts returning 404.
 */
import { z } from "zod";

export const POLAR = {
  api: "https://api.polar.sh/v1/customer-portal/license-keys",
  organizationId: "7b895518-e541-4ef4-abcd-7ceb68087173",
  checkoutUrl: "https://buy.polar.sh/polar_cl_tMZHp889lRH9KudwWCqQbXf26VcNFBDjiCAPq3Emvom",
  portalUrl: "https://polar.sh/applypilot-app/portal",
} as const;

/** Re-check an active key at most this often. */
export const LICENSE_RECHECK_MS = 24 * 60 * 60 * 1000;
/** Keep Cloud working offline / during a Polar outage for this long after the last good check. */
export const LICENSE_GRACE_MS = 7 * 24 * 60 * 60 * 1000;

export const CloudLicense = z.object({
  key: z.string(),
  activationId: z.string(),
  status: z.enum(["active", "invalid"]),
  email: z.string().optional(),
  expiresAt: z.string().nullable().optional(),
  checkedAt: z.string(),
});
export type CloudLicense = z.infer<typeof CloudLicense>;

/** Trim, upper-case, drop spaces and stray quotes from a pasted key. */
export function normalizeLicenseKey(raw: string): string {
  return raw.replace(/["'\s]/g, "").toUpperCase();
}

export function looksLikeLicenseKey(raw: string): boolean {
  return /^AP-[A-Z0-9]{4,}(-[A-Z0-9]{4,})+$/.test(normalizeLicenseKey(raw));
}

/** "AP-1A2B-…-9Z8Y" for display. */
export function maskLicenseKey(key: string): string {
  const parts = key.split("-");
  if (parts.length < 3) return key.slice(0, 4) + "…";
  return `${parts[0]}-${parts[1]}-…-${parts[parts.length - 1]}`;
}

export type LicenseResult =
  | { ok: true; license: CloudLicense }
  | { ok: false; reason: "not_found" | "limit_reached" | "network" | "unexpected"; message: string };

type Fetch = typeof fetch;

async function post(fetchImpl: Fetch, path: string, body: unknown): Promise<Response> {
  return fetchImpl(`${POLAR.api}/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(body),
  });
}

const now = () => new Date().toISOString();

/** Activate a key for this browser. `label` is shown to the customer in Polar's portal. */
export async function activateLicense(rawKey: string, label: string, fetchImpl: Fetch = fetch): Promise<LicenseResult> {
  const key = normalizeLicenseKey(rawKey);
  let res: Response;
  try {
    res = await post(fetchImpl, "activate", { key, organization_id: POLAR.organizationId, label: label.slice(0, 200) });
  } catch {
    return { ok: false, reason: "network", message: "Couldn't reach Polar. Check your connection and try again." };
  }
  if (res.status === 404) return { ok: false, reason: "not_found", message: "That key wasn't found, or its subscription has ended." };
  if (res.status === 403)
    return {
      ok: false,
      reason: "limit_reached",
      message: "This key is already active in 5 browsers. Remove one in your Polar customer portal, then try again.",
    };
  if (!res.ok) return { ok: false, reason: "unexpected", message: `Polar answered ${res.status}. Try again in a minute.` };
  const body = (await res.json()) as { id?: string; license_key?: { customer?: { email?: string }; expires_at?: string | null } };
  if (!body.id) return { ok: false, reason: "unexpected", message: "Polar didn't return an activation." };
  return {
    ok: true,
    license: {
      key,
      activationId: body.id,
      status: "active",
      email: body.license_key?.customer?.email,
      expiresAt: body.license_key?.expires_at ?? null,
      checkedAt: now(),
    },
  };
}

/** Check that an activated key is still granted (subscription active, not revoked). */
export async function validateLicense(lic: CloudLicense, fetchImpl: Fetch = fetch): Promise<LicenseResult> {
  let res: Response;
  try {
    res = await post(fetchImpl, "validate", { key: lic.key, organization_id: POLAR.organizationId, activation_id: lic.activationId });
  } catch {
    return { ok: false, reason: "network", message: "Couldn't reach Polar." };
  }
  if (res.status === 404) return { ok: false, reason: "not_found", message: "Your Cloud subscription has ended or the key was removed." };
  if (!res.ok) return { ok: false, reason: "unexpected", message: `Polar answered ${res.status}.` };
  const body = (await res.json()) as { status?: string; expires_at?: string | null; customer?: { email?: string } };
  if (body.status !== "granted") return { ok: false, reason: "not_found", message: "This key is no longer active." };
  return {
    ok: true,
    license: { ...lic, status: "active", email: body.customer?.email ?? lic.email, expiresAt: body.expires_at ?? null, checkedAt: now() },
  };
}

/** Free up this browser's slot. Best-effort: failures are ignored. */
export async function deactivateLicense(lic: CloudLicense, fetchImpl: Fetch = fetch): Promise<void> {
  try {
    await post(fetchImpl, "deactivate", { key: lic.key, organization_id: POLAR.organizationId, activation_id: lic.activationId });
  } catch {
    /* ignore */
  }
}

/** Does this license unlock Cloud right now, given when it was last confirmed? */
export function licenseUsable(lic: CloudLicense | undefined, at = Date.now()): boolean {
  if (!lic || lic.status !== "active") return false;
  if (lic.expiresAt && Date.parse(lic.expiresAt) < at) return false;
  return at - Date.parse(lic.checkedAt) < LICENSE_GRACE_MS;
}

export function licenseNeedsRecheck(lic: CloudLicense | undefined, at = Date.now()): boolean {
  return !!lic && lic.status === "active" && at - Date.parse(lic.checkedAt) > LICENSE_RECHECK_MS;
}
