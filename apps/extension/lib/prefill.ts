import { resolveCountry, type Hit, type VaultData, type LanguageTest } from "@applypilot/core";
import { uid } from "./files";

/** Where each prefilled value came from, for the "found in CV.pdf" tags. */
export type Sources = Partial<Record<string, string>>;

/** Apply extracted hits to the vault, never overwriting what the user already has. */
export function applyHits(d: VaultData, hits: Hit[]): { data: VaultData; sources: Sources } {
  const h = (k: Hit["key"]) => hits.find((x) => x.key === k);
  const sources: Sources = {};
  const p = { ...d.profile.personal, address: { ...d.profile.personal.address } };
  const setP = <K extends keyof typeof p>(field: K, k: Hit["key"], map: (v: string) => (typeof p)[K] | undefined = (v) => v as never) => {
    const hit = h(k);
    if (!hit || p[field]) return;
    const v = map(hit.value);
    if (v === undefined) return;
    p[field] = v;
    sources[`personal.${String(field)}`] = hit.source;
  };
  setP("firstNames", "firstNames");
  setP("lastName", "lastName");
  setP("email", "email");
  setP("phone", "phone");
  setP("dateOfBirth", "dateOfBirth");
  setP("placeOfBirth", "placeOfBirth");
  setP("nationality", "nationality", (v) => resolveCountry(v) ?? undefined);
  setP("countryOfBirth", "countryOfBirth");
  setP("gender", "gender", (v) => (v === "male" || v === "female" ? v : undefined));
  // home address, only when the profile has none yet
  if (!p.address.street && !p.address.city && h("city")) {
    for (const [field, k] of [["street", "street"], ["postalCode", "postalCode"], ["city", "city"], ["country", "addressCountry"]] as const) {
      const hit = h(k);
      if (hit) {
        p.address[field] = hit.value;
        sources[`personal.address.${field}`] = hit.source;
      }
    }
  }

  // degree: fill the first degree, or create one
  const degrees = [...d.profile.degrees];
  const hasStudy = ["institution", "degreeType", "subject", "grade"].some((k) => h(k as Hit["key"]));
  if (hasStudy) {
    const deg = degrees[0] ? { ...degrees[0] } : { id: uid(), period: {} };
    const num = (v: string) => (Number.isFinite(Number(v)) ? Number(v) : undefined);
    const setD = (field: "institution" | "degreeType" | "subject" | "graduationDate", k: Hit["key"]) => {
      const hit = h(k);
      if (hit && !deg[field]) {
        deg[field] = hit.value;
        sources[`degree.${field}`] = hit.source;
      }
    };
    setD("institution", "institution");
    setD("degreeType", "degreeType");
    setD("subject", "subject");
    setD("graduationDate", "graduationDate");
    for (const [field, k] of [["grade", "grade"], ["scaleMax", "scaleMax"], ["credits", "credits"]] as const) {
      const hit = h(k);
      if (hit && deg[field] === undefined && num(hit.value) !== undefined) {
        deg[field] = num(hit.value);
        sources[`degree.${field}`] = hit.source;
      }
    }
    if (deg.graduationDate && deg.completed === undefined) deg.completed = true;
    degrees[0] = deg;
  }

  // language test
  const tests = [...d.profile.languageTests];
  const lt = h("langTest");
  if (lt && !tests.some((t) => t.type === lt.value)) {
    const t: LanguageTest = {
      id: uid(),
      type: lt.value as LanguageTest["type"],
      language: "en",
      overall: h("langOverall")?.value,
      bands: { reading: h("langReading")?.value, listening: h("langListening")?.value, writing: h("langWriting")?.value, speaking: h("langSpeaking")?.value },
      testDate: h("langDate")?.value,
    };
    tests.push(t);
    sources["language"] = lt.source;
  }

  return {
    data: { ...d, profile: { ...d.profile, personal: p, degrees, languageTests: tests } },
    sources,
  };
}
