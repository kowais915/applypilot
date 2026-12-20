/** Shared Cloud actions for the side panel: connect, upgrade, open the account, keep the plan fresh. */
import { useEffect, useState } from "react";
import { accountUrl, connectUrl, fetchMe, type CloudMe } from "@applypilot/core";
import { useData } from "./store";

/** Open the cloud /connect page for this extension, remembering a one-time state to check the reply. */
export async function startConnect(upgrade: boolean) {
  const state = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
  await chrome.storage.session.set({ cloudConnect: { state, at: Date.now() } });
  await chrome.tabs.create({ url: connectUrl(chrome.runtime.id, state, { upgrade }) });
}

/** Signed in → straight to checkout; not signed in → sign up, connect, then checkout. */
export function upgrade(connected: boolean) {
  if (connected) void chrome.tabs.create({ url: accountUrl("/upgrade") });
  else void startConnect(true);
}

export const openAccount = () => void chrome.tabs.create({ url: accountUrl("/account") });

let lastFetch = 0;
let lastMe: CloudMe | null = null;

/**
 * The server's view of this account (plan, renewal, usage), fetched when the panel opens and at most
 * once a minute after that. A disconnected token clears the local link.
 */
export function useCloudMe(): { me: CloudMe | null; error: string | null } {
  const [data, update] = useData();
  const link = data.cloud;
  const [me, setMe] = useState<CloudMe | null>(lastMe);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!link) {
      lastMe = null;
      return setMe(null);
    }
    if (lastMe && Date.now() - lastFetch < 60_000) return setMe(lastMe);
    let live = true;
    lastFetch = Date.now();
    void fetchMe(link.token).then((r) => {
      if (!live) return;
      if (r.ok) {
        lastMe = r.value;
        setMe(r.value);
        setError(null);
        if (r.value.plan !== link.plan || r.value.email !== link.email)
          update((d) => (d.cloud ? { ...d, cloud: { ...d.cloud, plan: r.value.plan, email: r.value.email ?? d.cloud.email, checkedAt: new Date().toISOString() } } : d));
      } else if (r.reason === "revoked") {
        lastMe = null;
        update((d) => ({ ...d, cloud: undefined }));
        setError("This browser was disconnected from your account.");
      } else setError(r.message);
    });
    return () => {
      live = false;
    };
  }, [link?.token]);

  return { me, error };
}

/** Forget the cached account view (after disconnecting). */
export function resetCloudMe() {
  lastMe = null;
  lastFetch = 0;
}
