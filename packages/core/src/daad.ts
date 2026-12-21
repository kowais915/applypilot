/**
 * DAAD "International Programmes" → a Tracker programme.
 *
 * The content script reads a detail page into plain label/text pairs (the page is a list of
 * <dt>/<dd> facts); everything here is pure text work so it can be tested without a browser.
 */
import type { Programme } from "./schema";

export const DAAD_ORIGIN = "https://www2.daad.de";
const DETAIL_RX = /\/international-programmes\/(?:en|de)\/detail\/(\d+)\/?/;

export function daadIdFromUrl(url: string): string | null {
  return DETAIL_RX.exec(url)?.[1] ?? null;
}

export function daadDetailUrl(id: string, lang: "en" | "de" = "en"): string {
  return `${DAAD_ORIGIN}/deutschland/studienangebote/international-programmes/${lang}/detail/${id}/`;
}

/** What the page gives us, before interpretation. */
export interface DaadPage {
  id: string;
  url: string;
  /** "Artificial Intelligence" */
  title?: string;
  /** "Brandenburg University of Technology Cottbus-Senftenberg • Cottbus" */
  subtitle?: string;
  /** "Master's degree" from the card or header */
  degreeLine?: string;
  pairs: { label: string; text: string; links: string[] }[];
}

export type Admission = "open" | "nc" | "unknown";

/* ── admission mode (NC = numerus clausus: limited places, ranked by grade) ── */

const NO_NC = [
  /\bno (?:numerus clausus|nc)\b/i,
  /\b(?:open|unrestricted|free) admission\b/i,
  /\bno admission restrictions?\b/i,
  /\bwithout (?:an? )?(?:admission restriction|numerus clausus)\b/i,
  /\bnot (?:subject to )?(?:an? )?(?:admission )?restrict(?:ed|ion)/i,
  /\bzulassungsfrei\b/i,
  /\bnicht zulassungsbeschränkt\b/i,
  /\bohne (?:nc|numerus clausus)\b/i,
];
const NC = [
  /\bnumerus clausus\b/i,
  /\(nc\)|\bnc\b(?![-\w])/i,
  /\brestricted admission\b/i,
  /\bwith (?:local )?admission restrictions?\b/i,
  /\badmission (?:is )?restricted\b/i,
  /\badmission restrictions? (?:applies|apply)\b/i,
  /\bzulassungsbeschränkt\b/i,
  /\blimited number of (?:study )?places\b/i,
  /\b(?:study )?places are limited\b/i,
  /\bstudienplätze (?:sind )?begrenzt\b/i,
];

/** Reads NC/no-NC from the page text. Never guesses: "unknown" when the page doesn't say. */
export function detectAdmission(text: string): { admission: Admission; evidence?: string } {
  // the whole sentence the words are in, so the Tracker can quote it
  const snip = (m: RegExpExecArray) => {
    const before = text.slice(0, m.index);
    const start = Math.max(before.search(/[^.!?\n]*$/), 0);
    const endRel = text.slice(m.index + m[0].length).search(/[.!?\n]/);
    const end = endRel < 0 ? text.length : m.index + m[0].length + endRel + 1;
    const s = text.slice(start, end).replace(/^[^:]{1,60}:\s*/, "").replace(/\s+/g, " ").trim();
    return s.length > 240 ? s.slice(0, 237) + "…" : s;
  };
  for (const rx of NO_NC) {
    const m = rx.exec(text);
    if (m) return { admission: "open", evidence: snip(m) };
  }
  for (const rx of NC) {
    const m = rx.exec(text);
    if (m) return { admission: "nc", evidence: snip(m) };
  }
  return { admission: "unknown" };
}

/* ── application periods → the next upcoming deadline ── */

const MONTHS: Record<string, number> = {
  january: 1, jan: 1, januar: 1, february: 2, feb: 2, februar: 2, march: 3, mar: 3, märz: 3, maerz: 3, april: 4, apr: 4,
  may: 5, mai: 5, june: 6, jun: 6, juni: 6, july: 7, jul: 7, juli: 7, august: 8, aug: 8, september: 9, sep: 9, sept: 9,
  october: 10, oct: 10, oktober: 10, okt: 10, november: 11, nov: 11, december: 12, dec: 12, dezember: 12, dez: 12,
};
const DAY_MONTH = String.raw`(\d{1,2})\.?\s+([A-Za-zäÄ]{3,9})\.?(?:\s+(\d{4}))?`;
const DMY_NUM = String.raw`(\d{1,2})\.(\d{1,2})\.(\d{4})?`;

interface DayMonth { d: number; m: number; y?: number }
function dm(day: string, month: string, year?: string): DayMonth | null {
  const m = MONTHS[month.toLowerCase()];
  const d = Number(day);
  if (!m || d < 1 || d > 31) return null;
  return { d, m, y: year ? Number(year) : undefined };
}
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

export interface DaadPeriod {
  semester: "winter" | "summer" | "any";
  /** whom it applies to, as DAAD words it: "non-EU countries", "all countries", "EU countries" */
  who: string;
  opens?: DayMonth;
  deadline: DayMonth;
}

/** Splits DAAD's "The following is valid for applicants from: … For the winter semester: 15 November - 15 January" text. */
export function parsePeriods(text: string): DaadPeriod[] {
  const out: DaadPeriod[] = [];
  const blocks = text.split(/the following is valid for applicants from:?|folgendes gilt für bewerber(?:innen)? aus:?/i);
  for (const block of blocks) {
    const b = block.replace(/\s+/g, " ").trim();
    if (!b) continue;
    const who = /\b(non-EU countries|EU countries|all countries|Nicht-EU-Staaten|EU-Staaten|allen Staaten|alle Staaten)\b/i.exec(b)?.[1] ?? "all countries";
    // each "For the X semester:" segment inside the block
    const segs = b.split(/(?=for the (?:winter|summer) semester|für das (?:winter|sommer)semester)/i);
    for (const seg of segs) {
      const sem: DaadPeriod["semester"] = /winter/i.test(seg) ? "winter" : /summer|sommer/i.test(seg) ? "summer" : "any";
      const range = new RegExp(DAY_MONTH + String.raw`\s*(?:-|–|to|bis)\s*` + DAY_MONTH, "i").exec(seg);
      if (range) {
        const a = dm(range[1]!, range[2]!, range[3]);
        const z = dm(range[4]!, range[5]!, range[6]);
        if (z) out.push({ semester: sem, who, opens: a ?? undefined, deadline: z });
        continue;
      }
      const until = new RegExp(String.raw`(?:until|by|bis(?: zum)?|deadline:?)\s+` + DAY_MONTH, "i").exec(seg);
      if (until) {
        const z = dm(until[1]!, until[2]!, until[3]);
        if (z) out.push({ semester: sem, who, deadline: z });
        continue;
      }
      const num = new RegExp(DMY_NUM + String.raw`\s*(?:-|–|bis)\s*` + DMY_NUM).exec(seg);
      if (num) {
        out.push({ semester: sem, who, opens: { d: +num[1]!, m: +num[2]!, y: num[3] ? +num[3] : undefined }, deadline: { d: +num[4]!, m: +num[5]!, y: num[6] ? +num[6] : undefined } });
      }
    }
  }
  return out;
}

/**
 * The next deadline that hasn't passed. Applicants from outside the EU usually have the earliest
 * dates, so those win when the page lists several groups (unless the applicant is from the EU).
 */
export function nextDeadline(periods: DaadPeriod[], today: string, euApplicant = false): { opensAt?: string; deadline: string; semester: string } | null {
  const t = today.slice(0, 10);
  const [ty] = t.split("-").map(Number) as [number];
  const prefer = (p: DaadPeriod) => {
    const w = p.who.toLowerCase();
    if (euApplicant) return /^eu|^eu-/.test(w) ? 0 : /all/.test(w) ? 1 : 2;
    return /non-eu|nicht-eu/.test(w) ? 0 : /all|allen/.test(w) ? 1 : 2;
  };
  const cands: { opensAt?: string; deadline: string; semester: string; rank: number }[] = [];
  for (const p of periods) {
    for (const y of p.deadline.y ? [p.deadline.y] : [ty, ty + 1]) {
      const dl = iso(y, p.deadline.m, p.deadline.d);
      if (dl < t) continue;
      let opensAt: string | undefined;
      if (p.opens) {
        const oy = p.opens.y ?? (p.opens.m > p.deadline.m ? y - 1 : y);
        opensAt = iso(oy, p.opens.m, p.opens.d);
      }
      cands.push({ opensAt, deadline: dl, semester: semesterLabel(p.semester, dl), rank: prefer(p) });
      break;
    }
  }
  if (!cands.length) return null;
  cands.sort((a, b) => a.deadline.localeCompare(b.deadline) || a.rank - b.rank);
  // among deadlines for the same intake, keep the preferred applicant group
  const first = cands[0]!;
  const same = cands.filter((c) => c.semester === first.semester).sort((a, b) => a.rank - b.rank || a.deadline.localeCompare(b.deadline));
  const { rank: _r, ...best } = same[0]!;
  return best;
}

/** Deadline in Jan–Jun for winter → "WiSe YYYY/YY"; summer deadlines in Jul–Jan → "SoSe YYYY". */
function semesterLabel(sem: DaadPeriod["semester"], deadline: string): string {
  const [y, m] = deadline.split("-").map(Number) as [number, number];
  if (sem === "winter") {
    const start = m >= 10 ? y + 1 : y; // a deadline in Oct–Dec is for next year's winter intake
    return `WiSe ${start}/${String((start + 1) % 100).padStart(2, "0")}`;
  }
  if (sem === "summer") return `SoSe ${m >= 4 ? y + 1 : y}`;
  return "";
}

/* ── the whole page ── */

const find = (page: DaadPage, rx: RegExp) => page.pairs.find((p) => rx.test(p.label));
const clean = (s?: string, max = 600) => (s ? s.replace(/\s+/g, " ").trim().slice(0, max) || undefined : undefined);

export interface DaadProgramme {
  sourceId: string;
  sourceUrl: string;
  university: string;
  city?: string;
  name: string;
  degree?: string;
  language?: string;
  beginning?: string;
  duration?: string;
  tuition?: string;
  semesterContribution?: string;
  admission: Admission;
  admissionNote?: string;
  academicRequirements?: string;
  languageRequirements?: string;
  applicationPeriods?: string;
  applyVia?: "uni_assist" | "portal" | "other";
  portalUrl?: string;
  website?: string;
  contactEmail?: string;
  opensAt?: string;
  deadline?: string;
  semester?: string;
}

export function parseDaadPage(page: DaadPage, today: string, euApplicant = false): DaadProgramme {
  const [uni, city] = (page.subtitle ?? "").split(/\s*[•·|]\s*/);
  const allText = page.pairs.map((p) => `${p.label}: ${p.text}`).join("\n");

  const periodsPair = page.pairs.find((p) => /application (?:period|deadline)|bewerbungsfrist|bewerbungszeitraum/i.test(p.label) && !/more information|weitere informationen/i.test(p.label));
  const next = periodsPair ? nextDeadline(parsePeriods(periodsPair.text), today, euApplicant) : null;

  const via = find(page, /submit application|application method|bewerbung (?:an|über)|bewerbungsweg/i);
  const viaText = `${via?.text ?? ""} ${allText}`;
  const uniAssist = /uni-?assist/i.test(via?.text ?? "") || /apply (?:via|through) uni-?assist|uni-?assist\b.*\bapplication/i.test(viaText);
  const portalLink = via?.links.find((l) => /^https?:/.test(l) && !/daad\.de/.test(l));

  const websitePair = find(page, /course website|programme website|study programme website|website/i);
  const website = websitePair?.links.find((l) => /^https?:/.test(l) && !/daad\.de/.test(l));
  const mail = page.pairs.flatMap((p) => p.links).find((l) => l.startsWith("mailto:"))?.slice(7);

  const adm = detectAdmission(allText);

  return {
    sourceId: page.id,
    sourceUrl: page.url,
    university: clean(uni) ?? clean(find(page, /^(?:university|institution|hochschule)/i)?.text) ?? "",
    city: clean(city),
    name: clean(page.title) ?? "",
    degree: clean(page.degreeLine ?? find(page, /^degree|^abschluss/i)?.text, 80),
    language: clean(find(page, /teaching language|^language|unterrichtssprache/i)?.text, 120),
    beginning: clean(find(page, /^beginning|^studienbeginn/i)?.text, 120),
    duration: clean(find(page, /duration|regelstudienzeit|studiendauer/i)?.text, 60),
    tuition: clean(find(page, /^tuition fees? per semester|^studiengebühren/i)?.text ?? find(page, /tuition|gebühr/i)?.text, 300),
    semesterContribution: clean(find(page, /semester contribution|semesterbeitrag/i)?.text, 200),
    admission: adm.admission,
    admissionNote: adm.evidence,
    academicRequirements: clean(find(page, /academic admission requirements|zulassungsvoraussetzungen/i)?.text, 1200),
    languageRequirements: languageNeeds(page),
    applicationPeriods: clean(periodsPair?.text, 600),
    applyVia: uniAssist ? "uni_assist" : portalLink ? "portal" : via ? "other" : undefined,
    portalUrl: uniAssist ? "https://my.uni-assist.de/" : portalLink,
    website,
    contactEmail: mail,
    opensAt: next?.opensAt,
    deadline: next?.deadline,
    semester: next?.semester || undefined,
  };
}

/** "Language requirements", or DAAD's split "English language skills" / "German language skills" rows. */
function languageNeeds(page: DaadPage): string | undefined {
  const one = find(page, /^language requirements|^sprachkenntnisse$|^sprachanforderungen/i);
  if (one) return clean(one.text, 600);
  const parts = page.pairs
    .filter((p) => /^(english|german|englisch|deutsch)\w* language skills|^(englisch|deutsch)kenntnisse/i.test(p.label))
    .map((p) => `${/^(english|englisch)/i.test(p.label) ? "English" : "German"}: ${p.text}`);
  return clean(parts.join(" · "), 600);
}

/** New Tracker programme, or the existing one refreshed with the page's facts (user edits to name/notes kept). */
export function daadToProgramme(p: DaadProgramme, existing: Programme | undefined, newId: () => string): Programme {
  const base: Programme = existing ?? { id: newId(), university: "", name: "", requiredDocuments: [] };
  return {
    ...base,
    university: base.university || p.university,
    name: base.name || p.name,
    degree: base.degree ?? p.degree,
    semester: base.semester ?? p.semester,
    portal: base.portal ?? (p.applyVia === "uni_assist" ? "uni_assist" : undefined),
    portalUrl: base.portalUrl ?? p.portalUrl,
    deadline: base.deadline ?? p.deadline,
    opensAt: base.opensAt ?? p.opensAt,
    city: p.city,
    language: p.language,
    beginning: p.beginning,
    duration: p.duration,
    tuition: p.tuition,
    semesterContribution: p.semesterContribution,
    admission: p.admission,
    admissionNote: p.admissionNote,
    academicRequirements: p.academicRequirements,
    languageRequirements: p.languageRequirements,
    applicationPeriods: p.applicationPeriods,
    website: p.website,
    contactEmail: p.contactEmail,
    source: "daad",
    sourceId: p.sourceId,
    sourceUrl: p.sourceUrl,
    addedAt: base.addedAt ?? new Date().toISOString().slice(0, 10),
  };
}

/** No NC first, then unknown, then NC; within each, the soonest deadline first. */
export function sortByPreference<T extends { admission?: Admission; deadline?: string }>(list: T[]): T[] {
  const rank = (a?: Admission) => (a === "open" ? 0 : a === "nc" ? 2 : 1);
  return [...list].sort((a, b) => rank(a.admission) - rank(b.admission) || (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999"));
}
