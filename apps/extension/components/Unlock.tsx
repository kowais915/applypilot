import { useState, type FormEvent } from "react";
import { useStore } from "@/lib/store";
import { WrongPassphraseError } from "@/lib/vault/vault";
import { Button } from "./ui";

/** Shown only for vaults that an older version locked with a passphrase. Unlocking removes the lock for good. */
export function Unlock() {
  const store = useStore();
  const [p, setP] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      await store.unlock(p);
    } catch (e) {
      setErr(e instanceof WrongPassphraseError ? "Wrong passphrase." : e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      setP("");
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 p-6">
      <div>
        <img src="/icon/128.png" alt="" className="mb-3 h-10 w-10 rounded-[9px]" />
        <h1 className="text-xl font-semibold">Unlock ApplyPilot one last time</h1>
        <p className="mt-1 text-muted">
          You set a passphrase in an earlier version. Enter it once and ApplyPilot removes it. Your data stays encrypted with a key kept on this device, and you won&apos;t be asked again.
        </p>
      </div>
      <input type="password" autoFocus autoComplete="current-password" placeholder="Passphrase" value={p} onChange={(e) => setP(e.target.value)} />
      {err && <p className="text-[12px] text-red-700">{err}</p>}
      <Button type="submit" disabled={busy || !p}>
        {busy ? "Unlocking…" : "Unlock"}
      </Button>
      <button
        type="button"
        className="text-left text-[12px] text-muted underline"
        onClick={() => {
          if (confirm("Delete the locked profile and documents on this browser and start fresh? This can't be undone.")) void store.reset();
        }}
      >
        Forgot it? Start over
      </button>
    </form>
  );
}
