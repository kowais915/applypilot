import { formatGermanGrade, resolveCountry, type FieldKey, type VaultData } from "@applypilot/core";

/** What the in-page filler receives. Only values for keys it may fill; never passwords. */
export type FillValue =
  | { kind: "text"; value: string }
  | { kind: "date"; iso: string }
  | { kind: "country"; code: string; raw: string }
  | { kind: "gender"; value: string }
  | { kind: "salutation"; value: string };

export type FillData = Partial<Record<FieldKey, FillValue>>;

const text = (v: string | undefined): FillValue | undefined => (v && v.trim() ? { kind: "text", value: v.trim() } : undefined);
const country = (v: string | undefined): FillValue | undefined => {
  const code = resolveCountry(v);
  return code ? { kind: "country", code, raw: v ?? "" } : undefined;
};

export function buildFillData(d: VaultData): FillData {
  const p = d.profile.personal;
  const a = p.address;
  const streetAndNumber = [a.street, a.houseNumber].filter(Boolean).join(" ");
  const out: FillData = {
    firstNames: text(p.firstNames),
    lastName: text(p.lastName),
    birthName: text(p.birthName),
    academicTitle: text(p.academicTitle),
    dateOfBirth: p.dateOfBirth ? { kind: "date", iso: p.dateOfBirth } : undefined,
    placeOfBirth: text(p.placeOfBirth),
    countryOfBirth: country(p.countryOfBirth),
    nationality: country(p.nationality),
    secondNationality: country(p.secondNationality),
    gender: p.gender && p.gender !== "unspecified" ? { kind: "gender", value: p.gender } : undefined,
    salutation: p.salutation ? { kind: "salutation", value: p.salutation } : undefined,
    addressCountry: country(a.country),
    addressAddition: text(a.addressLine2),
    streetAndNumber: text(streetAndNumber),
    street: text(a.street),
    houseNumber: text(a.houseNumber),
    postalCode: text(a.postalCode),
    city: text(a.city),
    state: text(a.state),
    phone: text(p.phone),
    mobile: text(p.phone),
    email: text(p.email),
    emailRepeat: text(p.email),
  };
  // a second nationality equal to the first is a profile slip, never something to submit
  if (out.secondNationality && out.nationality && JSON.stringify(out.secondNationality) === JSON.stringify(out.nationality)) delete out.secondNationality;
  // drop empties so the filler can report "missing in profile" precisely
  for (const k of Object.keys(out) as FieldKey[]) if (!out[k]) delete out[k];
  return out;
}

/**
 * Profile values beyond the personal fields, for the AI matcher to point at on unfamiliar forms.
 * The AI only ever sees the key and its description (EXTRA_NAMES), never these values.
 */
export function buildExtraData(d: VaultData): Record<string, FillValue> {
  const out: Record<string, FillValue> = {};
  const put = (k: string, v: FillValue | undefined) => v && (out[k] = v);
  const degrees = [...d.profile.degrees].sort((a, b) => (a.graduationDate ?? a.period.to ?? "").localeCompare(b.graduationDate ?? b.period.to ?? ""));
  const deg = degrees[degrees.length - 1];
  if (deg) {
    put("degree.institution", text(deg.institution));
    put("degree.subject", text(deg.subject));
    put("degree.type", text(deg.degreeType));
    put("degree.country", country(deg.country));
    put("degree.city", text(deg.location));
    if (deg.graduationDate) put("degree.graduationDate", { kind: "date", iso: deg.graduationDate });
    if (deg.grade !== undefined) put("degree.grade", text(String(deg.grade)));
    if (deg.grade !== undefined && deg.scaleMax !== undefined && deg.scaleMin !== undefined) {
      try {
        put("degree.germanGrade", text(formatGermanGrade(deg.grade, deg.scaleMax, deg.scaleMin)));
      } catch {
        /* incomplete scale */
      }
    }
  }
  const test = d.profile.languageTests.find((t) => t.language === "en") ?? d.profile.languageTests[0];
  if (test) {
    put("languageTest.name", text(TEST_NAMES[test.type] ?? test.type));
    put("languageTest.overall", text(test.overall));
    if (test.testDate) put("languageTest.date", { kind: "date", iso: test.testDate });
  }
  return out;
}

const TEST_NAMES: Record<string, string> = {
  ielts_academic: "IELTS Academic",
  toefl_ibt: "TOEFL iBT",
  pte_academic: "PTE Academic",
  duolingo: "Duolingo English Test",
  cambridge: "Cambridge English",
  moi: "Medium of instruction letter",
  testdaf: "TestDaF",
  dsh: "DSH",
  goethe: "Goethe-Zertifikat",
  telc: "telc",
};

export const EXTRA_NAMES: Record<string, string> = {
  "degree.institution": "University of the applicant's latest degree",
  "degree.subject": "Subject / major of the latest degree",
  "degree.type": "Type of the latest degree (e.g. Bachelor of Science)",
  "degree.country": "Country where the latest degree was earned",
  "degree.city": "City of the university of the latest degree",
  "degree.graduationDate": "Graduation date of the latest degree",
  "degree.grade": "Final grade of the latest degree on its home scale",
  "degree.germanGrade": "Final grade converted to the German scale (1.0 best, 4.0 pass)",
  "languageTest.name": "Name of the English language test taken",
  "languageTest.overall": "Overall score of that language test",
  "languageTest.date": "Date of that language test",
};

/** Everything a page fill needs: profile values + answers learned from the user (+ optional AI matches). */
export interface FillJob {
  values: FillData;
  learned: { norm: string; kind: "text" | "select"; value: string }[];
  /** Extra profile values the AI may map fields to (see buildExtraData). */
  extra?: Record<string, FillValue>;
  /** AI matches for this page only: normalised label → key in values or extra. Never saved. */
  aiMap?: { norm: string; key: string }[];
  /** One-off text the user approved for a field (e.g. an AI draft they edited). Never saved. */
  direct?: { norm: string; value: string }[];
}

export function buildJob(d: VaultData): FillJob {
  return { values: buildFillData(d), learned: d.learned.map(({ norm, kind, value }) => ({ norm, kind, value })), extra: buildExtraData(d) };
}

/** Fields a registration usually requires; used to word the "missing in profile" list. */
export const FIELD_NAMES: Record<FieldKey, string> = {
  salutation: "Salutation",
  gender: "Gender",
  academicTitle: "Academic title",
  lastName: "Last name",
  firstNames: "First name(s)",
  birthName: "Birth name",
  dateOfBirth: "Date of birth",
  placeOfBirth: "Place of birth",
  countryOfBirth: "Country of birth",
  nationality: "Nationality",
  secondNationality: "Second nationality",
  addressCountry: "Country (address)",
  addressAddition: "Address addition",
  streetAndNumber: "Street and number",
  street: "Street",
  houseNumber: "House number",
  postalCode: "Postcode",
  city: "City",
  state: "State",
  phone: "Phone",
  mobile: "Mobile",
  email: "Email",
  emailRepeat: "Email (repeat)",
};
