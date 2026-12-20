import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { VaultData } from "@applypilot/core";
import { Vault, vaultMode } from "./vault/vault";

type Status = "loading" | "locked" | "unlocked";

interface Store {
  status: Status;
  data: VaultData | null;
  vault: Vault | null;
  saving: boolean;
  lastSavedAt: Date | null;
  error: string | null;
  /** Only for vaults locked with a passphrase by an older version: unlock once, then the lock is removed. */
  unlock(passphrase: string): Promise<void>;
  update(fn: (d: VaultData) => VaultData): void;
  flush(): Promise<void>;
  reset(): Promise<void>;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [data, setData] = useState<VaultData | null>(null);
  const [saving, setSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [vault, setVault] = useState<Vault | null>(null);
  const vaultRef = useRef<Vault | null>(null);
  const pending = useRef<VaultData | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const open = useCallback(async (v: Vault) => {
    vaultRef.current = v;
    setVault(v);
    setData(await v.load());
    setStatus("unlocked");
  }, []);

  // The vault opens silently with a key kept on this device. Older versions offered a passphrase
  // lock; such vaults are unlocked once and converted (see unlock below).
  useEffect(() => {
    (async () => {
      const mode = await vaultMode();
      if (mode === "passphrase") return setStatus("locked");
      await open(mode === "none" ? await Vault.createDevice() : await Vault.openDevice());
    })().catch((e) => setError(String(e)));
  }, [open]);

  // Pick up changes made elsewhere (welcome tab, background run)
  useEffect(() => {
    const onMsg = (m: { type?: string }) => {
      if (m?.type === "ap:vault-changed" && vaultRef.current) void vaultRef.current.load().then(setData);
    };
    chrome.runtime.onMessage.addListener(onMsg);
    return () => chrome.runtime.onMessage.removeListener(onMsg);
  }, []);

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const v = vaultRef.current;
    const d = pending.current;
    if (!v || !d) return;
    pending.current = null;
    setSaving(true);
    try {
      await v.save(d);
      setLastSavedAt(new Date());
      setError(null);
      chrome.runtime.sendMessage({ type: "ap:vault-changed" }).catch(() => {});
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }, []);

  const store: Store = {
    status,
    data,
    vault,
    saving,
    lastSavedAt,
    error,
    unlock: async (p) => {
      const v = await (await Vault.unlock(p)).removePassphrase();
      await open(v);
    },
    update: (fn) => {
      setData((prev) => {
        if (!prev) return prev;
        const n = fn(prev);
        const next = { ...n, profile: { ...n.profile, updatedAt: new Date().toISOString() } };
        pending.current = next;
        return next;
      });
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 500);
    },
    flush,
    reset: async () => {
      await Vault.destroy();
      await open(await Vault.createDevice());
    },
  };

  useEffect(() => {
    const onHide = () => void flush();
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [flush]);

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore outside provider");
  return s;
}

export function useData(): [VaultData, Store["update"]] {
  const s = useStore();
  if (!s.data) throw new Error("Vault locked");
  return [s.data, s.update];
}
