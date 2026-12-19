import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { VaultData, emptyVault } from "@applypilot/core";
import { deriveKey, KDF_ITERATIONS, openBytes, openJson, randomBytes, sealBytes, sealJson, type Sealed } from "./crypto";

/**
 * IndexedDB layout:
 *   meta  : "header" → Header
 *   vault : "data"   → Sealed(VaultData JSON), AAD "vault"
 *   blobs : <docId>  → Sealed(file bytes),     AAD "blob:<docId>"
 *
 * Two modes:
 *  - "device" (default): a random AES-256-GCM key generated as NON-EXTRACTABLE and stored as a CryptoKey
 *    object in IndexedDB. No passphrase to type; JS can use the key but can never read its bytes, and it
 *    never leaves this browser profile. Works from the background worker too, so a run needs no unlock.
 *  - "passphrase" (optional lock): key derived from the user's passphrase (PBKDF2-SHA256, 600k).
 */

interface DeviceHeader {
  version: 2;
  mode: "device";
  key: CryptoKey;
  check: Sealed;
  createdAt: string;
}
interface PassphraseHeader {
  version: 1 | 2;
  mode?: "passphrase";
  salt: Uint8Array;
  iterations: number;
  check: Sealed;
  createdAt: string;
}
type Header = DeviceHeader | PassphraseHeader;

interface ApDB extends DBSchema {
  meta: { key: string; value: Header };
  vault: { key: string; value: Sealed };
  blobs: { key: string; value: Sealed };
}

const DB_NAME = "applypilot";
const CHECK = "applypilot-vault-v1";

let dbp: Promise<IDBPDatabase<ApDB>> | null = null;
function db() {
  dbp ??= openDB<ApDB>(DB_NAME, 1, {
    upgrade(d) {
      d.createObjectStore("meta");
      d.createObjectStore("vault");
      d.createObjectStore("blobs");
    },
  });
  return dbp;
}

export class WrongPassphraseError extends Error {
  constructor() {
    super("Wrong passphrase");
  }
}

export type VaultMode = "none" | "device" | "passphrase";

export async function vaultMode(): Promise<VaultMode> {
  const h = await (await db()).get("meta", "header");
  if (!h) return "none";
  return "mode" in h && h.mode === "device" ? "device" : "passphrase";
}

/** Vaults from the first build (v1) always had a passphrase; they migrate to device mode on unlock. */
export async function isLegacyPassphraseVault(): Promise<boolean> {
  const h = await (await db()).get("meta", "header");
  return !!h && !("mode" in h && h.mode === "device") && h.version === 1;
}

export async function vaultExists(): Promise<boolean> {
  return (await vaultMode()) !== "none";
}

async function newDeviceKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

export class Vault {
  private constructor(
    private key: CryptoKey,
    readonly mode: "device" | "passphrase",
  ) {}

  /** Default: no passphrase. */
  static async createDevice(): Promise<Vault> {
    if (await vaultExists()) return Vault.openDevice();
    const key = await newDeviceKey();
    const header: DeviceHeader = { version: 2, mode: "device", key, check: await sealJson(key, CHECK, "check"), createdAt: new Date().toISOString() };
    await (await db()).put("meta", header, "header");
    const v = new Vault(key, "device");
    await v.save(emptyVault());
    return v;
  }

  static async openDevice(): Promise<Vault> {
    const h = await (await db()).get("meta", "header");
    if (!h || !("mode" in h) || h.mode !== "device") throw new Error("Vault is locked with a passphrase");
    return new Vault(h.key, "device");
  }

  /** Legacy / optional lock. */
  static async unlock(passphrase: string): Promise<Vault> {
    const header = await (await db()).get("meta", "header");
    if (!header || ("mode" in header && header.mode === "device")) throw new Error("No passphrase vault");
    const h = header as PassphraseHeader;
    const key = await deriveKey(passphrase, h.salt, h.iterations);
    try {
      if ((await openJson<string>(key, h.check, "check")) !== CHECK) throw new Error();
    } catch {
      throw new WrongPassphraseError();
    }
    return new Vault(key, "passphrase");
  }

  static async destroy(): Promise<void> {
    const d = await db();
    await Promise.all([d.clear("meta"), d.clear("vault"), d.clear("blobs")]);
  }

  /** Re-encrypt everything under a new key, then swap the header. */
  private async rekey(newKey: CryptoKey, header: Header): Promise<Vault> {
    const d = await db();
    const data = await this.load();
    const ids = (await d.getAllKeys("blobs")) as string[];
    const blobs: [string, ArrayBuffer][] = [];
    for (const id of ids) {
      const b = await this.getBlob(id);
      if (b) blobs.push([id, b]);
    }
    const next = new Vault(newKey, "mode" in header && header.mode === "device" ? "device" : "passphrase");
    const sealedData = await sealJson(newKey, data, "vault");
    const sealedBlobs = await Promise.all(blobs.map(async ([id, b]) => [id, await sealBytes(newKey, b, `blob:${id}`)] as const));
    const tx = d.transaction(["meta", "vault", "blobs"], "readwrite");
    await Promise.all([
      tx.objectStore("vault").put(sealedData, "data"),
      ...sealedBlobs.map(([id, s]) => tx.objectStore("blobs").put(s, id)),
      tx.objectStore("meta").put(header, "header"),
    ]);
    await tx.done;
    return next;
  }

  async addPassphrase(passphrase: string): Promise<Vault> {
    if (passphrase.length < 10) throw new Error("Use at least 10 characters");
    const salt = randomBytes(16);
    const key = await deriveKey(passphrase, salt);
    return this.rekey(key, { version: 2, mode: "passphrase", salt, iterations: KDF_ITERATIONS, check: await sealJson(key, CHECK, "check"), createdAt: new Date().toISOString() });
  }

  async removePassphrase(): Promise<Vault> {
    const key = await newDeviceKey();
    return this.rekey(key, { version: 2, mode: "device", key, check: await sealJson(key, CHECK, "check"), createdAt: new Date().toISOString() });
  }

  async load(): Promise<VaultData> {
    const sealed = await (await db()).get("vault", "data");
    if (!sealed) return emptyVault();
    const raw = await openJson<VaultData>(this.key, sealed, "vault");
    const parsed = VaultData.safeParse(raw);
    if (parsed.success) return parsed.data;
    console.warn("[vault] schema mismatch, loading raw", parsed.error.issues);
    return { ...emptyVault(), ...raw };
  }

  async save(data: VaultData): Promise<void> {
    await (await db()).put("vault", await sealJson(this.key, data, "vault"), "data");
  }

  async putBlob(docId: string, bytes: ArrayBuffer): Promise<void> {
    await (await db()).put("blobs", await sealBytes(this.key, bytes, `blob:${docId}`), docId);
  }

  async getBlob(docId: string): Promise<ArrayBuffer | null> {
    const sealed = await (await db()).get("blobs", docId);
    return sealed ? openBytes(this.key, sealed, `blob:${docId}`) : null;
  }

  async deleteBlob(docId: string): Promise<void> {
    await (await db()).delete("blobs", docId);
  }

  async getFile(docId: string, fileName: string, mimeType: string): Promise<File | null> {
    const bytes = await this.getBlob(docId);
    return bytes ? new File([bytes], fileName, { type: mimeType }) : null;
  }
}
