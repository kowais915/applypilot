/** Single place for launch-time switches. */
export const SITE = {
  name: "ApplyPilot",
  cloudPriceUsd: "1.99",
  githubUrl: "https://github.com/kowais915/applypilot",
  /** Beta: download from GitHub releases. Replace with the Chrome Web Store URL once listed. */
  downloadUrl: "https://github.com/kowais915/applypilot/releases/latest/download/applypilot-chrome.zip",
  chromeStoreUrl: null as string | null,
  openSource: true,
  /** ApplyPilot Cloud app: sign up (Clerk), then Polar checkout. */
  cloudUpgradeUrl: "https://app.applypilot.owaisbuilds.com/upgrade",
  /** Flip to true once Polar has approved the account and the extension's AI features ship. */
  cloudAvailable: false,
};
