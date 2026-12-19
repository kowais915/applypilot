/** Single place for launch-time switches. */
export const SITE = {
  name: "ApplyPilot",
  cloudPriceUsd: "1.99",
  githubUrl: "https://github.com/kowais915/applypilot",
  /** Beta: download from GitHub releases. Replace with the Chrome Web Store URL once listed. */
  downloadUrl: "https://github.com/kowais915/applypilot/releases/latest/download/applypilot-chrome.zip",
  chromeStoreUrl: null as string | null,
  openSource: true,
  /** Clerk sign-up / billing will replace this. */
  cloudAvailable: false,
};
