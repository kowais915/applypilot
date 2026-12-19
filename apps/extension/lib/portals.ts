export type PortalId = "uni_assist" | "hisinone" | "campusonline" | "generic" | "none";

export interface PortalInfo {
  id: PortalId;
  name: string;
  host: string;
}

const RULES: { id: PortalId; name: string; test: (u: URL) => boolean }[] = [
  { id: "uni_assist", name: "uni-assist (My assist)", test: (u) => u.hostname === "my.uni-assist.de" },
  {
    id: "hisinone",
    name: "HISinOne",
    test: (u) => u.hostname.endsWith(".hispro.de") || /\/qisserver\/pages\//.test(u.pathname),
  },
  {
    id: "campusonline",
    name: "CAMPUSonline",
    test: (u) => /campusonline|\/co\/|heico/i.test(u.hostname + u.pathname),
  },
];

export function detectPortal(rawUrl: string): PortalInfo {
  let u: URL;
  try {
    u = new URL(rawUrl);
  } catch {
    return { id: "none", name: "No page", host: "" };
  }
  if (!/^https?:$/.test(u.protocol)) return { id: "none", name: "Not a web page", host: "" };
  const hit = RULES.find((r) => r.test(u));
  return hit ? { id: hit.id, name: hit.name, host: u.hostname } : { id: "generic", name: "Generic form", host: u.hostname };
}
