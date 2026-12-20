import { useEffect, useRef, useState } from "react";
import { isOnboarded, setOnboarded } from "@/lib/onboarding";
import { Welcome } from "@/components/Welcome";
import { useStore } from "@/lib/store";
import { Unlock } from "@/components/Unlock";
import { ThisPage } from "@/components/ThisPage";
import { Profile } from "@/components/Profile";
import { Documents } from "@/components/Documents";
import { Tracker } from "@/components/Tracker";
import { Settings } from "@/components/Settings";
import { cx } from "@/components/ui";
import { AccountChip } from "@/components/AccountChip";

const TABS = [
  ["page", "This page"],
  ["profile", "Profile"],
  ["documents", "Docs"],
  ["tracker", "Tracker"],
  ["settings", "⚙"],
] as const;
type Tab = (typeof TABS)[number][0];

export default function App() {
  const store = useStore();
  const [tab, setTab] = useState<Tab>("page");
  const [onboarded, setOnb] = useState<boolean | null>(null);

  useEffect(() => {
    chrome.action.setBadgeText({ text: "" }).catch(() => {});
    void isOnboarded().then(setOnb);
    const onChange = (c: Record<string, chrome.storage.StorageChange>) => c.onboarded && setOnb(c.onboarded.newValue === true);
    chrome.storage.local.onChanged.addListener(onChange);
    return () => chrome.storage.local.onChanged.removeListener(onChange);
  }, []);

  // people who set up before this flag existed shouldn't see setup again (checked once, at load)
  const legacyChecked = useRef(false);
  useEffect(() => {
    if (legacyChecked.current || onboarded === null || !store.data) return;
    legacyChecked.current = true;
    if (onboarded === false && (store.data.profile.personal.lastName || store.data.documents.length)) {
      void setOnboarded();
      setOnb(true);
    }
  }, [onboarded, store.data]);

  if (store.status === "loading" || onboarded === null) return <div className="p-6 text-muted">Loading…</div>;
  if (store.status !== "unlocked") return <Unlock />;
  if (!onboarded) return <Welcome compact onFinish={() => setOnb(true)} />;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b border-line bg-paper/95 backdrop-blur">
        <div className="flex items-center justify-between px-3 pt-2.5">
          <div className="flex items-center gap-2">
            <img src="/icon/32.png" alt="" className="h-6 w-6 rounded-[5px]" />
            <span className="font-semibold">ApplyPilot</span>
            <span className="text-[10px] text-muted" title="Your data is encrypted on this device">
              {store.error ? <span className="text-red-700">save failed</span> : store.saving ? "saving…" : "🔒"}
            </span>
          </div>
          <AccountChip />
        </div>
        <nav className="flex gap-0.5 px-2 pt-2">
          {TABS.map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={cx("rounded-t-md px-2.5 py-1.5 text-[12px] font-medium", tab === id ? "border-b-2 border-ink text-ink" : "text-muted hover:text-ink")}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>
      <main className="flex-1 p-3">

        {tab === "page" && <ThisPage goTo={setTab} />}
        {tab === "profile" && <Profile />}
        {tab === "documents" && <Documents />}
        {tab === "tracker" && <Tracker />}
        {tab === "settings" && <Settings />}
      </main>
    </div>
  );
}
