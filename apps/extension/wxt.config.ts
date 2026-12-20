import { defineConfig } from "wxt";
import tailwindcss from "@tailwindcss/vite";

// https://wxt.dev/api/config.html
export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  zip: { artifactTemplate: "applypilot-{{version}}-{{browser}}.zip" },
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: {
    name: "ApplyPilot",
    description: "Fills German university registrations and applications up to the Submit button. You review and submit.",
    permissions: ["storage", "unlimitedStorage", "sidePanel", "activeTab", "scripting", "tabs"],
    // Portals are matched by content scripts; the generic fallback is injected on demand via activeTab.
    // Known portals work out of the box (HISinOne is always under /qisserver/). Other portals: one-click permission request.
    host_permissions: ["https://my.uni-assist.de/*", "https://mya-backend.uni-assist.de/*", "https://*/qisserver/*", "https://app.applypilot.owaisbuilds.com/*"],
    optional_host_permissions: ["https://*/*", "http://*/*"],
    // Lets the ApplyPilot Cloud /connect page hand this extension its device token (and nothing else).
    externally_connectable: { matches: ["https://app.applypilot.owaisbuilds.com/*"] },
    action: { default_title: "Open ApplyPilot" },
    side_panel: { default_path: "sidepanel.html" },
  },
});
