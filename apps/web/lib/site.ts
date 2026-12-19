/** Single place for launch-time switches. */
export const SITE = {
  name: "ApplyPilot",
  cloudPriceUsd: "1.99",
  githubUrl: "https://github.com/kowais915/applypilot",
  /** Beta: download from GitHub releases. Replace with the Chrome Web Store URL once listed. */
  downloadUrl: "https://github.com/kowais915/applypilot/releases/latest/download/applypilot-chrome.zip",
  chromeStoreUrl: null as string | null,
  openSource: true,
  /** Polar checkout for ApplyPilot Cloud (org "applypilot-app"). */
  cloudCheckoutUrl: "https://buy.polar.sh/polar_cl_tMZHp889lRH9KudwWCqQbXf26VcNFBDjiCAPq3Emvom",
  cloudPortalUrl: "https://polar.sh/applypilot-app/portal",
  /** Flip to true once the cloud AI proxy is live and Polar has approved the account. */
  cloudAvailable: false,
};
