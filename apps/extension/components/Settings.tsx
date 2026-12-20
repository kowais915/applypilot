import {
  AI_PROVIDERS,
  CLOUD,
  accountUrl,
  aiSettingsValid,
  connectUrl,
  disconnectCloud,
  fetchMe,
  presetFor,
  type AiProviderKind,
  type CloudMe,
} from "@applypilot/core";
import { askAi, ensureAiPermission, primeAiPermission } from "@/lib/ai";
import { useData, useStore } from "@/lib/store";
import { Button, Card, Field, Select, Text } from "./ui";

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

/** Open the cloud /connect page for this extension, remembering a one-time state to check the reply. */
async function startConnect(upgrade: boolean) {
  const state = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
  await chrome.storage.session.set({ cloudConnect: { state, at: Date.now() } });
  await chrome.tabs.create({ url: connectUrl(chrome.runtime.id, state, { upgrade }) });
}

const MODEL_HINT: Partial<Record<AiProviderKind, string>> = {
  openai: "The model name from your OpenAI account, e.g. a current mini model.",
  anthropic: "The model name from your Anthropic console, e.g. a current Haiku model.",
  openai_compatible: "As your provider names it, e.g. on OpenRouter vendor/model.",
  ollama: "A model you've pulled, e.g. llama3.2.",
  deepseek: "deepseek-chat unless you want another.",
};

const fmtDate = (d: string | null) => (d ? new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "");

function CloudCard() {
  const [data, update] = useData();
  const link = data.cloud;
  const [me, setMe] = useState<CloudMe | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Ask the server for the current plan whenever the card shows (and after connecting).
  useEffect(() => {
    if (!link) return setMe(null);
    let live = true;
    void fetchMe(link.token).then((r) => {
      if (!live) return;
      if (r.ok) {
        setMe(r.value);
        setMsg(null);
        if (r.value.plan !== link.plan) update((d) => (d.cloud ? { ...d, cloud: { ...d.cloud, plan: r.value.plan, checkedAt: new Date().toISOString() } } : d));
      } else if (r.reason === "revoked") {
        update((d) => ({ ...d, cloud: undefined }));
        setMsg("This browser was disconnected from your account.");
      } else setMsg(r.message);
    });
    return () => {
      live = false;
    };
  }, [link?.token]);

  async function disconnect() {
    if (!link) return;
    setBusy(true);
    await disconnectCloud(link.token);
    update((d) => ({ ...d, cloud: undefined }));
    setBusy(false);
    setMsg("Disconnected. Your subscription isn't affected.");
  }

  const plan = me?.plan ?? link?.plan;
  return (
    <Card title="ApplyPilot Cloud">
      {!link ? (
        <>
          <p className="text-[12px] text-muted">
            Filling works without an account. Cloud adds AI help for ${CLOUD.priceUsd} a month: you create an account, pay, and this browser connects by itself.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void startConnect(true)}>Get Cloud</Button>
            <Button variant="ghost" onClick={() => void startConnect(false)}>
              Already have Cloud? Sign in
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-[12px]">
            Connected{link.email ? ` as ${link.email}` : ""}.{" "}
            {plan === "cloud" ? (
              <b>Cloud is on.</b>
            ) : plan === "free" ? (
              <span>No Cloud subscription yet.</span>
            ) : null}
          </p>
          {me?.plan === "cloud" && (
            <p className="text-[12px] text-muted">
              {me.endsAt ? `Cancelled; on until ${fmtDate(me.endsAt)}.` : me.renewsAt ? `Renews ${fmtDate(me.renewsAt)}.` : ""} AI today: {me.usage.requests} of {me.limits.requestsPerDay} requests.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {plan !== "cloud" && <Button onClick={() => void chrome.tabs.create({ url: accountUrl("/upgrade") })}>Get Cloud (${CLOUD.priceUsd}/mo)</Button>}
            <Button variant="ghost" onClick={() => void chrome.tabs.create({ url: accountUrl("/account") })}>
              Account
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => void disconnect()}>
              Disconnect
            </Button>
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
  const [test, setTest] = useState<string | null>(null);
  useEffect(() => void primeAiPermission(data.ai), [data.ai.provider, data.ai.baseUrl]);

  async function runTest() {
    // permission first, while Chrome still counts this as the user's click
    if (!(await ensureAiPermission(ai))) return setTest("Permission refused.");
    setTest("…");
    await store.flush();
    const r = await askAi(data, { system: "Reply with the single word OK.", user: "Say OK.", maxTokens: 5, temperature: 0 });
    setTest(r.ok ? "✅ Works." : `❌ ${r.message}`);
  }
  const [confirmReset, setConfirmReset] = useState("");

  function exportProfile() {
    // Export excludes the AI key, the Cloud token and document blobs.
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
          Optional. Used when you ask for it on a page: to match fields ApplyPilot doesn&apos;t recognise (only field names are sent, never your answers), and to draft long answers (only what you tick is sent).
        </p>
        <Field label="Provider">
          <Select
            value={ai.provider}
            onChange={(v) => {
              const p = presetFor((v ?? "none") as AiProviderKind);
              setAi({ provider: p.kind, baseUrl: p.defaultBaseUrl, model: p.defaultModel });
              setTest(null);
            }}
            options={AI_PROVIDERS.map((p) => [p.kind, p.plan === "cloud" ? `${p.name} — Cloud` : p.name] as const)}
          />
        </Field>
        <p className="text-[12px] text-muted">{preset.note}</p>

        {preset.plan === "cloud" && (
          <p className="rounded-md bg-mark/30 px-3 py-2 text-[12px]">
            {data.cloud?.plan === "cloud" ? "Uses your ApplyPilot Cloud subscription." : "Needs ApplyPilot Cloud. Connect in the card above."}
          </p>
        )}
        {(ai.provider === "openai_compatible" || ai.provider === "ollama" || preset.needsKey) && (
          <>
            <Field label="Base URL">
              <Text type="url" value={ai.baseUrl} onChange={(baseUrl) => setAi({ baseUrl })} />
            </Field>
            <Field label="Model" hint={MODEL_HINT[ai.provider]}>
              <Text value={ai.model} onChange={(model) => setAi({ model })} />
            </Field>
          </>
        )}
        {ai.provider === "ollama" && (
          <p className="text-[11px] text-muted">
            Ollama only answers browser extensions you allow. Start it with <code>OLLAMA_ORIGINS=chrome-extension://*</code> set.
          </p>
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
        {ai.provider !== "none" && !aiSettingsValid(ai) && <p className="text-[12px] text-warn">⚠️ Incomplete — AI stays off until filled.</p>}
        {ai.provider !== "none" && (
          <div className="flex items-center gap-2">
            <Button variant="ghost" disabled={test === "…"} onClick={() => void runTest()}>
              Test connection
            </Button>
            {test && test !== "…" && <span className="text-[12px]">{test}</span>}
          </div>
        )}
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={ai.useForFieldMapping} onChange={(e) => setAi({ useForFieldMapping: e.target.checked })} />
          <span>Offer to match fields ApplyPilot doesn&apos;t recognise</span>
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={ai.useForDrafting} onChange={(e) => setAi({ useForDrafting: e.target.checked })} />
          <span>Offer drafts for long answers like motivation letters (you edit every draft)</span>
        </label>
      </Card>

      <Card title="Your data">
        <p className="text-[12px] text-muted">Your profile and documents are encrypted with a key that never leaves this browser.</p>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={exportProfile}>
            Export profile (JSON)
          </Button>
        </div>
      </Card>

      <Card title="Danger zone">
        <p className="text-[12px] text-muted">Deletes your profile, documents and tracker from this browser.</p>
        <input placeholder='Type "delete" to confirm' value={confirmReset} onChange={(e) => setConfirmReset(e.target.value)} />
        <Button variant="danger" disabled={confirmReset !== "delete"} onClick={() => void store.reset()}>
          Delete vault permanently
        </Button>
      </Card>
    </div>
  );
}
