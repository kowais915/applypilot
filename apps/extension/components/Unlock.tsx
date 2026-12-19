import { useState, type FormEvent } from "react";
import { useStore } from "@/lib/store";
import { WrongPassphraseError } from "@/lib/vault/vault";
import { Button } from "./ui";

export function Unlock() {
  const store = useStore();
  const creating = false;
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    if (creating) {
      if (p1.length < 10) return setErr("Use at least 10 characters. A short sentence works well.");
      if (p1 !== p2) return setErr("Passphrases don’t match.");
    }
    setBusy(true);
    try {
      await store.unlock(p1);
    } catch (e) {
      setErr(e instanceof WrongPassphraseError ? "Wrong passphrase." : e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      setP1("");
      setP2("");
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 p-6">
      <div>
        <img src="/icon/128.png" alt="" className="mb-3 h-10 w-10 rounded-[9px]" />
        <h1 className="text-xl font-semibold">{creating ? "Create your vault" : "Unlock ApplyPilot"}</h1>
        <p className="mt-1 text-muted">
          {creating
            ? "Your profile and documents are encrypted on this device with a key derived from this passphrase. We can’t recover it for you."
            : "Enter your passphrase once. If this vault is from an earlier version, ApplyPilot removes the passphrase afterwards so you won't be asked again."}
        </p>
      </div>
      <input type="password" autoFocus autoComplete={creating ? "new-password" : "current-password"} placeholder="Passphrase" value={p1} onChange={(e) => setP1(e.target.value)} />
      {creating && <input type="password" autoComplete="new-password" placeholder="Repeat passphrase" value={p2} onChange={(e) => setP2(e.target.value)} />}
      {err && <p className="text-[12px] text-red-700">{err}</p>}
      <Button type="submit" disabled={busy || !p1}>
        {busy ? (creating ? "Creating…" : "Unlocking…") : creating ? "Create vault" : "Unlock"}
      </Button>
      <p className="text-[11px] text-muted">This is only for the vault.</p>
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
