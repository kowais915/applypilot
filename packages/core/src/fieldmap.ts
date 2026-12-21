/**
 * Label → profile field matching (EN + DE) for registration and personal-data pages.
 * Pure: the content script supplies label text + control kind, this decides what goes in.
 */
import { isDeclaration, normalise } from "./denylist";

export type FieldKey =
  | "salutation"
  | "gender"
  | "academicTitle"
  | "lastName"
  | "firstNames"
  | "birthName"
  | "dateOfBirth"
  | "placeOfBirth"
  | "countryOfBirth"
  | "nationality"
  | "secondNationality"
  | "addressCountry"
  | "addressAddition"
  | "streetAndNumber"
  | "street"
  | "houseNumber"
  | "postalCode"
  | "city"
  | "state"
  | "phone"
  | "mobile"
  | "email"
  | "emailRepeat";

/** Controls that are never ours to fill. */
export type Blocked = "password" | "captcha" | "declaration" | "external_login";

export interface MatchResult {
  key?: FieldKey;
  blocked?: Blocked;
  confidence: "high" | "medium" | "low";
}

type Rule = [FieldKey, RegExp];

// Order matters: specific before general.
const RULES: Rule[] = [
  ["emailRepeat", /\b(repeat|confirm|re-?enter|wiederhol|bestatig)\w*\b.*\be-?mail\b|\be-?mail\b.*\b(repeat|confirm|wiederhol|bestatig)/],
  ["email", /\be-?mail\b/],
  ["secondNationality", /(\b(second|other|weitere|zweite)\b|(^|\s)2(nd|\.)?\s).*\b(nationality|citizenship|staatsangehorigkeit)/],
  ["nationality", /\b(nationality|citizenship|staatsangehorigkeit|staatsburgerschaft)\b/],
  ["countryOfBirth", /\b(country of birth|birth country|geburtsland)\b/],
  ["placeOfBirth", /\b(place of birth|birth ?place|city of birth|geburtsort)\b/],
  ["dateOfBirth", /\b(date of birth|birth ?date|birthday|geburtsdatum|geboren am)\b/],
  ["birthName", /\b(birth name|maiden name|geburtsname)\b/],
  ["salutation", /\b(salutation|anrede|form of address)\b/],
  ["gender", /\b(gender|sex|geschlecht)\b/],
  ["academicTitle", /\b(academic (degree|title)|akademischer (grad|titel)|^title$|^titel$)\b/],
  ["firstNames", /\b(first ?names?|given names?|forenames?|vornamen?|rufname)\b/],
  ["lastName", /\b(surname|last ?name|family name|nachname|familienname)\b/],
  ["streetAndNumber", /\b(street and (house )?(no|number)|strasse und hausnummer|strasse\/hausnummer|strasse, hausnummer|address line 1)\b/],
  ["houseNumber", /\b(house (no|number)|hausnummer|hausnr)\b/],
  ["street", /\b(street|strasse)\b/],
  ["addressAddition", /\b(address addition|address line 2|c\/o|adresszusatz|zusatz)\b/],
  ["postalCode", /\b(post ?code|postal code|zip|plz|postleitzahl)\b/],
  ["city", /\b(city|town|ort|wohnort|stadt)\b/],
  ["state", /\b(state|province|region|bundesland)\b/],
  ["mobile", /\b(mobile|cell|handy|mobil)\b/],
  ["phone", /\b(phone|telephone|telefon|tel)\b/],
  ["addressCountry", /\b(country|land|staat)\b/],
];

const CAPTCHA = /\b(captcha|security question|sicherheitsfrage|spam ?schutz|are you human|rechenaufgabe|verification code|bestatigungscode)\b/;
const EXTERNAL = /\b(bid|ban|applicant id|bewerber-?id|authentication number|hochschulstart)\b/;
const SKIP = /\b(pseudonym|artist name|kunstlername)\b/;

export function matchField(label: string, kind: "text" | "select" | "date" | "checkbox" | "radio" | "password" | "email" | "tel" | "other"): MatchResult {
  const t = normalise(label.replace(/^\s*\*\s*/, "").replace(/\*/g, ""));
  if (kind === "password" || /\b(password|passwort|kennwort)\b/.test(t)) return { blocked: "password", confidence: "high" };
  if (CAPTCHA.test(t)) return { blocked: "captcha", confidence: "high" };
  if ((kind === "checkbox" || kind === "radio") && isDeclaration(label)) return { blocked: "declaration", confidence: "high" };
  if (EXTERNAL.test(t)) return { blocked: "external_login", confidence: "high" };
  if (SKIP.test(t) || !t) return { confidence: "low" };
  for (const [key, rx] of RULES) {
    if (rx.test(t)) {
      // a bare "Name" is ambiguous; short labels match with high confidence
      const conf = t.split(" ").length <= 5 ? "high" : "medium";
      return { key, confidence: conf };
    }
  }
  if (/^name$/.test(t)) return { key: "lastName", confidence: "low" };
  return { confidence: "low" };
}

/** Choose a date format from the input's placeholder / page language. */
export function dateFormatFor(placeholder: string, inputType: string, lang: string): "iso" | "mdy" | "dmy-dot" | "dmy-slash" {
  if (inputType === "date") return "iso";
  const p = placeholder.toLowerCase();
  if (/mm\/dd\/(yyyy|jjjj)/.test(p)) return "mdy";
  if (/(dd|tt)\.mm\.(yyyy|jjjj)/.test(p)) return "dmy-dot";
  if (/(dd|tt)\/mm\/(yyyy|jjjj)/.test(p)) return "dmy-slash";
  if (/yyyy-mm-dd/.test(p)) return "iso";
  return lang.startsWith("de") ? "dmy-dot" : "dmy-dot";
}

export function formatDate(iso: string, f: ReturnType<typeof dateFormatFor>): string {
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return "";
  switch (f) {
    case "iso":
      return iso;
    case "mdy":
      return `${m}/${d}/${y}`;
    case "dmy-slash":
      return `${d}/${m}/${y}`;
    default:
      return `${d}.${m}.${y}`;
  }
}

/** Words a gender/salutation dropdown may use. */
export const GENDER_WORDS: Record<string, string[]> = {
  male: ["male", "mannlich", "man", "mr", "herr", "m"],
  female: ["female", "weiblich", "woman", "ms", "mrs", "frau", "w", "f"],
  diverse: ["diverse", "divers", "other", "non-binary", "d", "x"],
  unspecified: ["not specified", "keine angabe", "ohne angabe", "prefer not to say", "unknown"],
};
export const SALUTATION_WORDS: Record<string, string[]> = {
  mr: ["mr", "mr.", "herr"],
  ms: ["ms", "ms.", "mrs", "frau"],
  mx: ["mx", "divers"],
  none: ["none", "keine", "ohne anrede", "keine angabe"],
};

export function matchWordOption(words: string[], options: string[]): number {
  const opts = options.map((o) => normalise(o));
  let i = opts.findIndex((o) => words.includes(o));
  if (i >= 0) return i;
  i = opts.findIndex((o) => words.some((w) => w.length > 2 && o.startsWith(w)));
  return i;
}

/** Label normalisation for learned answers: drop asterisks, punctuation, "(optional)". */
export function normLabel(label: string): string {
  return normalise(label.replace(/\*/g, "").replace(/\((optional|freiwillig)\)/gi, ""))
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** "03/14/2001" in an mm/dd/yyyy field → ISO. */
export function parseDateInput(value: string, f: ReturnType<typeof dateFormatFor>): string | null {
  const v = value.trim();
  let m: RegExpExecArray | null;
  if (f === "iso" && (m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v))) return v;
  if (f === "mdy" && (m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v))) return iso(m[3]!, m[1]!, m[2]!);
  if ((m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(v))) return iso(m[3]!, m[2]!, m[1]!);
  return null;
}
function iso(y: string, mo: string, d: string): string | null {
  const s = `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
  const dt = new Date(s + "T00:00:00Z");
  return Number.isNaN(dt.getTime()) || dt.getUTCDate() !== Number(d) ? null : s;
}

/** Reverse of GENDER_WORDS / SALUTATION_WORDS for an option text. */
export function wordKey(map: Record<string, string[]>, optionText: string): string | null {
  const n = normalise(optionText);
  for (const [k, words] of Object.entries(map)) if (words.includes(n)) return k;
  return null;
}

/** "Canal View Road 12" → { street: "Canal View Road", houseNumber: "12" }; "Hauptstr. 5a" too. */
export function splitStreet(v: string): { street: string; houseNumber?: string } {
  const m = /^(.*?)[\s,]+(\d+[a-zA-Z]?(?:[-/]\d+[a-zA-Z]?)?)$/.exec(v.trim());
  return m ? { street: m[1]!.trim(), houseNumber: m[2] } : { street: v.trim() };
}
