import { useEffect, useState } from "react";
import {
  AI_PROVIDERS,
  POLAR,
  activateLicense,
  aiSettingsValid,
  deactivateLicense,
  licenseNeedsRecheck,
  licenseUsable,
  looksLikeLicenseKey,
  maskLicenseKey,
  presetFor,
  validateLicense,
  type AiProviderKind,
} from "@applypilot/core";
import { useData, useStore } from "@/lib/store";
import { Button, Card, Field, Select, Text } from "./ui";

function PassphraseLock() {
  const store = useStore();
  const [p, setP] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const locked = store.vault?.mode === "passphrase";
  return (
    <div className="space-y-2 border-t border-line pt-2.5">
      <p className="text-[12px] text-muted">
        {locked
          ? "Passphrase lock is on. You'll be asked for it after 15 minutes idle, and runs need the panel unlocked."
          : "Your vault is encrypted with a key that never leaves this browser. Add a passphrase if other people use this computer."}
      </p>
      {locked ? (
        <Button variant="ghost" disabled={busy} onClick={async () => { setBusy(true); await store.removePassphrase(); setBusy(false); setMsg("Passphrase removed."); }}>
          Remove passphrase
        </Button>
      ) : (
        <div className="flex gap-2">
          <input type="password" autoComplete="new-password" placeholder="New passphrase (10+ characters)" value={p} onChange={(e) => setP(e.target.value)} />
          <Button
            variant="ghost"
            disabled={busy || p.length < 10}
            onClick={async () => {
              setBusy(true);
              try { await store.addPassphrase(p); setMsg("Passphrase lock added."); setP(""); } catch (e) { setMsg(String(e)); }
              setBusy(false);
            }}
          >
            Add lock
          </Button>
        </div>
      )}
      {msg && <p className="text-[12px]">{msg}</p>}
    </div>
  );
}

function AutoFillSwitch() {
  const [on, setOn] = useState(true);
  useEffect(() => {
    chrome.storage.local.get("autoFill").then((r) => setOn(r.autoFill !== false));
  }, []);
  return (
    <label className="flex items-start gap-2.5">
      <input
        type="checkbox"
        checked={on}
        onChange={(e) => {
          setOn(e.target.checked);
          void chrome.storage.local.set({ autoFill: e.target.checked });
        }}
      />
      <span>
        <b className="block">Fill portal forms automatically</b>
        <span className="text-[12px] text-muted">On uni-assist and HISinOne pages, ApplyPilot fills as soon as the form opens. One click on Undo puts everything back.</span>
      </span>
    </label>
  );
}

function browserLabel(): string {
  const ua = navigator.userAgent;
  const os = /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : /CrOS/.test(ua) ? "ChromeOS" : /Linux/.test(ua) ? "Linux" : "computer";
  return `Chrome on ${os}`;
}

function CloudCard() {
  const [data, update] = useData();
  const lic = data.cloud;
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const active = licenseUsable(lic);

  // Re-check once a day while the panel is open; a cancelled subscription turns Cloud off.
  useEffect(() => {
    if (!lic || !licenseNeedsRecheck(lic)) return;
    void validateLicense(lic).then((r) => {
      if (r.ok) update((d) => ({ ...d, cloud: r.license }));
      else if (r.reason === "not_found") update((d) => (d.cloud ? { ...d, cloud: { ...d.cloud, status: "invalid" } } : d));
      // network/unexpected: keep the last good check; the grace period covers short outages.
    });
  }, [lic?.checkedAt]);

  async function activate() {
    setBusy(true);
    setMsg(null);
    const r = await activateLicense(key, browserLabel());
    setBusy(false);
    if (!r.ok) return setMsg(r.message);
    update((d) => ({ ...d, cloud: r.license }));
    setKey("");
    setMsg("Cloud is on in this browser.");
  }

  async function remove() {
    if (!lic) return;
    setBusy(true);
    await deactivateLicense(lic);
    update((d) => ({ ...d, cloud: undefined }));
    setBusy(false);
    setMsg("Removed from this browser. Your subscription isn't affected.");
  }

  return (
    <Card title="ApplyPilot Cloud">
      {lic && active ? (
        <>
          <p className="text-[12px]">
            <b>Active</b> with key <code>{maskLicenseKey(lic.key)}</code>
            {lic.email ? ` (${lic.email})` : ""}.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={() => void chrome.tabs.create({ url: POLAR.portalUrl })}>
              Manage subscription
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => void remove()}>
              Remove from this browser
            </Button>
          </div>
        </>
      ) : (
        <>
          {lic && !active && (
            <p className="rounded-md bg-mark/30 px-3 py-2 text-[12px]">
              Your Cloud key <code>{maskLicenseKey(lic.key)}</code> isn&apos;t active any more. Renew it, or paste a new key below.
            </p>
          )}
          <p className="text-[12px] text-muted">
            Cloud adds hosted AI for $1.99 a month. Filling works without it. After you buy, Polar emails you a key that starts with AP-.
          </p>
          <div className="flex gap-2">
            <input
              autoComplete="off"
              spellCheck={false}
              placeholder="AP-XXXX-XXXX-XXXX"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && looksLikeLicenseKey(key) && void activate()}
            />
            <Button disabled={busy || !looksLikeLicenseKey(key)} onClick={() => void activate()}>
              Activate
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={() => void chrome.tabs.create({ url: POLAR.checkoutUrl })}>
              Get Cloud ($1.99/mo)
            </Button>
            {lic && (
              <Button variant="ghost" onClick={() => update((d) => ({ ...d, cloud: undefined }))}>
                Forget old key
              </Button>
            )}
          </div>
        </>
      )}
      {msg && <p className="text-[12px]">{msg}</p>}
    </Card>
  );
}

export function Settings() {
  const [data, update] = useData();
  const store = useStore();
  const ai = data.ai;
  const preset = presetFor(ai.provider);
  const setAi = (p: Partial<typeof ai>) => update((d) => ({ ...d, ai: { ...d.ai, ...p } }));
  const [showKey, setShowKey] = useState(false);
  const [confirmReset, setConfirmReset] = useState("");

  function exportProfile() {
    // Export excludes the AI key, the Cloud license and document blobs.
    const { ai: _ai, cloud: _cloud, ...rest } = data;
    const blob = new Blob([JSON.stringify(rest, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `applypilot-profile-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  }

  return (
    <div className="space-y-3">
      <Card title="Filling">
        <AutoFillSwitch />
      </Card>
      <CloudCard />
      <Card title="AI assist">
        <p className="text-[12px] text-muted">
          Used only when the rule-based matcher is unsure (phase 2). Only field labels and options are sent — never your profile values or documents.
        </p>
        <Field label="Provider">
          <Select
            value={ai.provider}
            onChange={(v) => {
              const p = presetFor((v ?? "none") as AiProviderKind);
              setAi({ provider: p.kind, baseUrl: p.defaultBaseUrl, model: p.defaultModel });
            }}
            options={AI_PROVIDERS.map((p) => [p.kind, p.plan === "cloud" ? `${p.name} — Cloud` : p.name] as const)}
          />
        </Field>
        <p className="text-[12px] text-muted">{preset.note}</p>

        {preset.plan === "cloud" && (
          <p className="rounded-md bg-mark/30 px-3 py-2 text-[12px]">
            {licenseUsable(data.cloud) ? "Uses your ApplyPilot Cloud subscription." : "Needs ApplyPilot Cloud. Activate a key in the card above."}
          </p>
        )}
        {(ai.provider === "openai_compatible" || ai.provider === "ollama" || preset.needsKey) && (
          <>
            <Field label="Base URL">
              <Text type="url" value={ai.baseUrl} onChange={(baseUrl) => setAi({ baseUrl })} />
            </Field>
            <Field label="Model">
              <Text value={ai.model} onChange={(model) => setAi({ model })} />
            </Field>
          </>
        )}
        {preset.needsKey && (
          <Field label="API key" hint="Stored inside your encrypted vault. Sent only to the provider above.">
            <div className="flex gap-2">
              <input
                type={showKey ? "text" : "password"}
                autoComplete="off"
                value={ai.apiKey ?? ""}
                onChange={(e) => setAi({ apiKey: e.target.value || undefined })}
              />
              <Button variant="ghost" onClick={() => setShowKey((s) => !s)}>
                {showKey ? "Hide" : "Show"}
              </Button>
            </div>
          </Field>
        )}
        {ai.provider !== "none" && !aiSettingsValid(ai) && <p className="text-[12px] text-warn">⚠️ Incomplete — AI will stay off until filled.</p>}
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={ai.useForDrafting} onChange={(e) => setAi({ useForDrafting: e.target.checked })} />
          <span>Allow drafting motivation letters (you review every draft)</span>
        </label>
      </Card>

      <Card title="Vault">
        <div className="flex gap-2">
          <Button variant="ghost" onClick={exportProfile}>
            Export profile (JSON)
          </Button>
          {store.vault?.mode === "passphrase" && (
            <Button variant="ghost" onClick={() => store.lock()}>
              Lock now
            </Button>
          )}
        </div>
        <PassphraseLock />
      </Card>

      <Card title="Danger zone">
        <p className="text-[12px] text-muted">Deletes your profile, documents and tracker from this browser. Your passphrase can’t be recovered, so this is also the way out if you forget it.</p>
        <input placeholder='Type "delete" to confirm' value={confirmReset} onChange={(e) => setConfirmReset(e.target.value)} />
        <Button variant="danger" disabled={confirmReset !== "delete"} onClick={() => void store.reset()}>
          Delete vault permanently
        </Button>
      </Card>
    </div>
  );
}
