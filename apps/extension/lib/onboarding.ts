/** First-run state. Kept outside the vault so the panel knows what to show before anything loads. */
export async function isOnboarded(): Promise<boolean> {
  const r = await chrome.storage.local.get("onboarded");
  return r.onboarded === true;
}

export async function setOnboarded(): Promise<void> {
  await chrome.storage.local.set({ onboarded: true });
  await chrome.action.setBadgeText({ text: "" }).catch(() => {});
}
