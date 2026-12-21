/**
 * Prefill a profile from the text of the user's own documents (CV, transcript, degree, IELTS…).
 * Heuristic, no AI. Every hit carries its source and is shown to the user to confirm,
 * so nothing reaches a portal unconfirmed (rule 6: never invent data).
 */
import { resolveCountry } from "./countries";
import { dmyToIso } from "./dates";
import type { DocumentLabel } from "./schema";

export type ExtractKey =
  | "firstNames"
  | "lastName"
  | "email"
  | "phone"
  | "dateOfBirth"
  | "nationality"
  | "placeOfBirth"
  | "countryOfBirth"
  | "gender"
  | "street"
  | "postalCode"
  | "city"
  | "addressCountry"
  | "institution"
  | "degreeType"
  | "subject"
  | "grade"
  | "scaleMax"
  | "graduationDate"
  | "credits"
  | "langTest"
  | "langOverall"
  | "langReading"
  | "langListening"
  | "langWriting"
  | "langSpeaking"
  | "langDate";

export interface Hit {
  key: ExtractKey;
  value: string;
  source: string; // file name
  confidence: "high" | "medium";
}

export interface DocText {
  fileName: string;
  label: DocumentLabel;
  text: string;
}

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, januar: 1,
  feb: 2, february: 2, februar: 2,
  mar: 3, march: 3, marz: 3, märz: 3,
  apr: 4, april: 4,
  may: 5, mai: 5,
  jun: 6, june: 6, juni: 6,
  jul: 7, july: 7, juli: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, okt: 10, oktober: 10,
  nov: 11, november: 11,
  dec: 12, december: 12, dez: 12, dezember: 12,
};

/** "14.03.2001", "14/03/2001", "2001-03-14", "14 March 2001", "March 14, 2001", "14-MAR-2001" → ISO */
export function parseAnyDate(s: string): string | null {
  const t = s.trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (m) return dmyToIso(`${m[3]}.${m[2]}.${m[1]}`);
  m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(t);
  if (m) return dmyToIso(t);
  m = /^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([A-Za-zäÄ]{3,9})\.?[\s-,]+(\d{4})$/.exec(t);
  if (m) {
    const mo = MONTHS[m[2]!.toLowerCase()];
    return mo ? dmyToIso(`${m[1]}.${mo}.${m[3]}`) : null;
  }
  m = /^([A-Za-zäÄ]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/.exec(t);
  if (m) {
    const mo = MONTHS[m[1]!.toLowerCase()];
    return mo ? dmyToIso(`${m[2]}.${mo}.${m[3]}`) : null;
  }
  return null;
}

const DATE_RX = String.raw`(\d{4}-\d{2}-\d{2}|\d{1,2}[./-]\d{1,2}[./-]\d{4}|\d{1,2}(?:st|nd|rd|th)?[\s-]+[A-Za-zäÄ]{3,9}\.?[\s-,]+\d{4}|[A-Za-zäÄ]{3,9}\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4})`;

function labelled(text: string, labels: string, valueRx: string): string | null {
  const rx = new RegExp(String.raw`(?:${labels})[ \t]*[:\-–]?[ \t]*${valueRx}`, "i");
  const m = rx.exec(text);
  return m?.[1]?.trim() ?? null;
}

const NAME_STOP = /\b(curriculum|vitae|resume|résumé|lebenslauf|cv|profile|contact|address|email|phone|transcript|university|certificate)\b/i;

function guessNameFromTop(text: string): { first: string; last: string } | null {
  const lines = text.split(/\n/).map((l) => l.trim()).filter(Boolean).slice(0, 6);
  for (const l of lines) {
    if (NAME_STOP.test(l) || /[@\d|•]/.test(l)) continue;
    const words = l.split(/\s+/);
    if (words.length < 2 || words.length > 4) continue;
    if (!words.every((w) => /^[A-ZÄÖÜ][a-zäöüß'’-]+$|^[A-ZÄÖÜ]{2,}$/.test(w))) continue;
    const norm = words.map((w) => (w === w.toUpperCase() ? w[0] + w.slice(1).toLowerCase() : w));
    return { first: norm.slice(0, -1).join(" "), last: norm[norm.length - 1]! };
  }
  return null;
}

/** "(+92) 3001234567" → "+92 3001234567"; "0049 …" → "+49 …" */
function cleanPhone(raw: string): string {
  return raw.replace(/^\((\+?\d{1,3})\)/, "$1").replace(/^\(/, "").replace(/^00/, "+").replace(/\s+/g, " ").trim();
}

const DEGREE_LEAD = /^(?:(?:BSC|BS|BE|BENG|MSC|MS|B\.?\s?Sc\.?|M\.?\s?Sc\.?|Bachelor|Master)\b[^A-Z]*(?:\([^)]*\))?\s*(?:in|of|IN|OF)\s+)?(?:[A-Z&]{2,}\s+)+(?=[A-Z][a-z])/;

/** Keep just the school's name from a CV line like "BSC IN COMPUTER ENGINEERING Ghulam Ishaq Khan Institute … (2019)". */
export function cleanInstitution(line: string): string {
  const parts = line.split(/\s[–—-]\s|\s\|\s/);
  let s = parts.find((p) => /University|Universität|Institute|College|Hochschule|School of/.test(p)) ?? line;
  s = s.replace(/^[^A-Za-zÄÖÜ]+/, "").replace(DEGREE_LEAD, "");
  s = s.replace(/^(?:Bachelor|Master)[^–—-]*?\bin\s+[A-Z][a-z]+(?:\s[A-Z][a-z]+)?\s+(?=[A-Z][a-z]+\s(?:[A-Z][a-z]+\s){0,4}(?:University|Institute|College))/, "");
  return s.replace(/\s+\(?\d{4}.*$/, "").trim().slice(0, 120);
}

/** "Post office Mardan Road, 23200, Mardan, Pakistan (Home)" / "Musterstr. 5, 10115 Berlin, Germany" → parts. */
export function splitAddress(raw: string | null): { street?: string; postalCode?: string; city?: string; country?: string } | null {
  if (!raw) return null;
  const parts = raw.replace(/\s*\([^)]*\)\s*$/, "").split(/\s*,\s*/).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  const out: { street?: string; postalCode?: string; city?: string; country?: string } = {};
  const last = resolveCountry(parts[parts.length - 1]);
  if (last) {
    out.country = last;
    parts.pop();
  }
  const pcIdx = parts.findIndex((p) => /^\d{4,6}\b/.test(p));
  if (pcIdx < 0) return null; // no postcode: too ambiguous to split
  const m = /^(\d{4,6})\s*(.*)$/.exec(parts[pcIdx]!)!;
  out.postalCode = m[1];
  out.city = m[2] || parts[pcIdx + 1];
  out.street = parts.slice(0, pcIdx).join(", ") || undefined;
  if (!out.city) return null;
  return out;
}

export function extractProfile(docs: DocText[]): Hit[] {
  const hits: Hit[] = [];
  const add = (key: ExtractKey, value: string | null | undefined, source: string, confidence: Hit["confidence"] = "medium") => {
    if (!value) return;
    const v = value.replace(/\s+/g, " ").trim();
    if (!v) return;
    if (hits.some((h) => h.key === key)) return; // first (highest-priority doc) wins
    hits.push({ key, value: v, source, confidence });
  };

  // CV first, then transcripts/degree, then the rest
  const order: DocumentLabel[] = ["cv", "degree_transcript_merged", "transcript", "degree", "language_test", "passport"];
  const sorted = [...docs].sort((a, b) => {
    const ia = order.indexOf(a.label);
    const ib = order.indexOf(b.label);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });

  for (const d of sorted) {
    const t = d.text.replace(/\r/g, "");
    const src = d.fileName;

    // ── identity / contact ──
    add("email", /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.exec(t)?.[0], src, "high");
    const phone = /\(?(?:\+|00)\d{1,3}\)?[\s-]?\(?\d{1,4}\)?(?:[\s-]?\d{2,4}){2,4}/.exec(t)?.[0];
    add("phone", phone ? cleanPhone(phone) : null, src, "high");

    const dobRaw = labelled(t, "date of birth|birth date|d\\.?o\\.?b\\.?|geburtsdatum|born(?: on)?", DATE_RX);
    add("dateOfBirth", dobRaw ? parseAnyDate(dobRaw) : null, src, "high");
    add("nationality", labelled(t, "nationality|citizenship|staatsangehörigkeit", "([A-Z][a-zA-Z]+(?:[ \\t][A-Z][a-zA-Z]+)?)"), src, "high");
    const pob = labelled(t, "place of birth|birthplace|geburtsort", "([A-Z][a-zA-Z]+(?:[ ,\\t]+[A-Z][a-zA-Z]+)?)");
    if (pob) {
      // "Mardan, Pakistan" → place "Mardan", country of birth PK
      const m = /^(.+?),\s*([^,]+)$/.exec(pob);
      const cc = m ? resolveCountry(m[2]) : null;
      add("placeOfBirth", cc ? m![1] : pob, src);
      if (cc) add("countryOfBirth", cc, src);
    }
    // gender, only where a document states it: "Sex: M", "Gender: Female", IELTS "Date of Birth 18/01/2001  M"
    const sex =
      labelled(t, "\\bsex|\\bgender|geschlecht", "(male|female|männlich|weiblich|m|f|w)\\b") ??
      new RegExp(String.raw`date of birth[ \t:]*` + DATE_RX + String.raw`[ \t]+(M|F)\b`, "i").exec(t)?.[2] ??
      // IELTS Test Report Form: the sex letter sits before the scheme code ("M  Private Candidate")
      (/ielts/i.test(t) ? /(?:^|\n)[ \t]*(M|F)[ \t]+(?:Private Candidate|Candidate|Scheme)/.exec(t)?.[1] : undefined) ??
      null;
    if (sex) add("gender", /^(m|male|männlich)$/i.test(sex) ? "male" : "female", src, "high");
    if (d.label === "cv") {
      const addr = splitAddress(labelled(t, "(?<![Ee]-?mail[ \\t])(?<!IP[ \\t])(?:home |postal )?address|anschrift", "([^\\n]{6,120}?)(?=\\s+\\((?:home|wohnsitz)\\)|\\s{3,}|\\n|$)"));
      if (addr) {
        add("street", addr.street, src);
        add("postalCode", addr.postalCode, src);
        add("city", addr.city, src);
        add("addressCountry", addr.country, src);
      }
    }

    // names only from documents that state them in passport order (not test reports: "KHAN ALI")
    if (["cv", "passport", "transcript", "degree", "degree_transcript_merged"].includes(d.label)) {
      const labelledName = labelled(t, "full name|name of (?:the )?(?:student|candidate)|student name|name", "([A-Z][A-Za-z'’-]+(?:[ \\t]+[A-Z][A-Za-z'’-]+){1,3})");
      if (labelledName) {
        const parts = labelledName.split(/\s+/).map((w) => (w === w.toUpperCase() ? w[0] + w.slice(1).toLowerCase() : w));
        add("firstNames", parts.slice(0, -1).join(" "), src);
        add("lastName", parts[parts.length - 1], src);
      } else if (d.label === "cv") {
        const n = guessNameFromTop(t);
        if (n) {
          add("firstNames", n.first, src);
          add("lastName", n.last, src);
        }
      }
    }

    // ── studies ──
    if (["cv", "transcript", "degree", "degree_transcript_merged"].includes(d.label)) {
      const inst = /^.*\b(?:University|Universität|Institute|College|Hochschule|Technische Universität|School of [A-Z][a-z]+)\b.*$/m.exec(t)?.[0];
      add("institution", inst ? cleanInstitution(inst) : null, src);

      const deg = /\b(Bachelor of [A-Z][a-z]+(?: [A-Z][a-z]+)?|Master of [A-Z][a-z]+|B\.?\s?Sc\.?|B\.?\s?S\.?|B\.?\s?E\.?|B\.?\s?Tech\.?|BSCS|BBA)\b(?:[ \t]*(?:\((?:Hons\.?|[A-Za-z.]{2,8})\))?[ \t]*(?:in|of|,)?[ \t]*([A-Z][A-Za-z&]+(?:[ \t](?:and|&|[A-Z][a-z][A-Za-z]*)){0,4}))?/.exec(t);
      if (deg) {
        add("degreeType", deg[1]!.replace(/\s+/g, " "), src);
        if (deg[2] && !/University|Institute|College/.test(deg[2])) add("subject", deg[2], src);
      }
      // CV headings in capitals: "BSC IN COMPUTER ENGINEERING Ghulam Ishaq Khan Institute…"
      const capsDeg = /\b(BSC|BS|BE|BENG|MSC|MS|BACHELOR OF [A-Z]+|MASTER OF [A-Z]+)\s+(?:IN|OF)\s+([A-Z][A-Z&]+(?: (?:AND|&|[A-Z]{2,}))*)(?=\s+[A-Z][a-z]|\s*$)/m.exec(t);
      if (capsDeg) {
        const title = (w: string) => w.toLowerCase().replace(/\b(?!and\b)[a-z]/g, (c) => c.toUpperCase());
        add("subject", title(capsDeg[2]!), src);
      }

      const cg = /\b(?:C?GPA|CPGA|cumulative grade point average)\s*[:\-]?\s*([0-9](?:\.[0-9]{1,3})?)\s*(?:\/|out of|of)\s*([0-9](?:\.[0-9]{1,2})?)/i.exec(t);
      if (cg) {
        add("grade", cg[1], src, "high");
        add("scaleMax", cg[2], src, "high");
      } else {
        const pct = /\b(?:percentage|aggregate|marks obtained)\s*[:\-]?\s*(\d{2}(?:\.\d{1,2})?)\s*%/i.exec(t);
        if (pct) {
          add("grade", pct[1], src);
          add("scaleMax", "100", src);
        }
      }
      const cr = /\b(?:total\s+)?(?:credit hours|credits|ects)\s*(?:earned|completed|attempted)?\s*[:\-]?\s*(\d{2,3})\b/i.exec(t) ?? /\b(\d{2,3})\s*(?:credit hours|ects)\b/i.exec(t);
      add("credits", cr?.[1], src);
      const grad = labelled(t, "date of (?:graduation|completion|result declaration|issue)|graduation date|completed on|degree awarded on", DATE_RX);
      add("graduationDate", grad ? parseAnyDate(grad) : null, src);
    }

    // ── language test ──
    if (d.label === "language_test" || /ielts|toefl|test report form/i.test(t)) {
      if (/ielts/i.test(t)) add("langTest", "ielts_academic", src, "high");
      else if (/toefl/i.test(t)) add("langTest", "toefl_ibt", src, "high");
      else if (/pearson|pte academic/i.test(t)) add("langTest", "pte_academic", src, "high");
      add("langOverall", labelled(t, "overall band score|overall band|overall score|total score|overall", "([0-9]{1,3}(?:\\.[05])?)"), src, "high");
      add("langListening", labelled(t, "listening", "([0-9]{1,2}(?:\\.[05])?)"), src);
      add("langReading", labelled(t, "reading", "([0-9]{1,2}(?:\\.[05])?)"), src);
      add("langWriting", labelled(t, "writing", "([0-9]{1,2}(?:\\.[05])?)"), src);
      add("langSpeaking", labelled(t, "speaking", "([0-9]{1,2}(?:\\.[05])?)"), src);
      const ld = labelled(t, "test date|date of test|date", DATE_RX);
      add("langDate", ld ? parseAnyDate(ld) : null, src);
    }
  }
  return hits;
}
