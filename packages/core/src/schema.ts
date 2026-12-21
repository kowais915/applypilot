import { z } from "zod";
import { CloudLinkField } from "./cloud";

/**
 * Data model for ApplyPilot.
 * Everything here lives LOCALLY, encrypted in IndexedDB (see apps/extension/lib/vault).
 * Rule 6: never invent data — every leaf is optional/nullable so "unknown" is representable
 * and the filler can leave a field empty + flag it instead of guessing.
 */

const id = () => z.string().min(1);
/** "MM/YYYY" */
export const MonthYear = z.string().regex(/^(0[1-9]|1[0-2])\/\d{4}$/, "Use MM/YYYY");
/** ISO date "YYYY-MM-DD" (rendered to D/M/Y dropdowns etc. by adapters) */
export const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

export const Period = z.object({
  from: MonthYear.optional(),
  to: MonthYear.optional(), // empty = ongoing
});
export type Period = z.infer<typeof Period>;

export const Address = z.object({
  street: z.string().optional(),
  houseNumber: z.string().optional(),
  addressLine2: z.string().optional(),
  postalCode: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  country: z.string().optional(), // ISO 3166-1 alpha-2
});

export const Personal = z.object({
  salutation: z.enum(["mr", "ms", "mx", "none"]).optional(),
  gender: z.enum(["male", "female", "diverse", "unspecified"]).optional(),
  academicTitle: z.string().optional(),
  /** exactly as in passport */
  firstNames: z.string().optional(),
  lastName: z.string().optional(),
  birthName: z.string().optional(),
  dateOfBirth: IsoDate.optional(),
  placeOfBirth: z.string().optional(),
  countryOfBirth: z.string().optional(),
  nationality: z.string().optional(),
  secondNationality: z.string().optional(),
  passportNumber: z.string().optional(),
  address: Address.default({}),
  email: z.string().email().optional(),
  phone: z.string().optional(), // E.164 preferred
  preferredLanguage: z.enum(["en", "de"]).default("en"),
});
export type Personal = z.infer<typeof Personal>;

export const School = z.object({
  id: id(),
  period: Period.default({}),
  name: z.string().optional(),
  location: z.string().optional(),
  country: z.string().optional(),
  certificateName: z.string().optional(),
  certificateDate: IsoDate.optional(),
  marksObtained: z.number().optional(),
  marksTotal: z.number().optional(),
  minimumPassingMarks: z.number().optional(),
});
export type School = z.infer<typeof School>;

export const CreditSystem = z.enum(["ects", "credit_hours", "other"]);

export const Degree = z.object({
  id: id(),
  institution: z.string().optional(),
  location: z.string().optional(),
  country: z.string().optional(),
  subject: z.string().optional(),
  degreeType: z.string().optional(), // e.g. "Bachelor of Science"
  level: z.enum(["bachelor", "master", "diploma", "other"]).optional(),
  period: Period.default({}),
  completed: z.boolean().optional(),
  graduationDate: IsoDate.optional(),
  credits: z.number().optional(),
  creditSystem: CreditSystem.optional(),
  /** e.g. "136 credit hours ≈ 240 ECTS per university letter" */
  creditExplanation: z.string().optional(),
  grade: z.number().optional(),
  /** worst PASSING grade on the home scale (Nmin) */
  scaleMin: z.number().optional(),
  /** best grade on the home scale (Nmax) */
  scaleMax: z.number().optional(),
});
export type Degree = z.infer<typeof Degree>;

export const LanguageTestType = z.enum([
  "ielts_academic",
  "toefl_ibt",
  "pte_academic",
  "duolingo",
  "cambridge",
  "moi", // medium of instruction letter
  "testdaf",
  "dsh",
  "goethe",
  "telc",
  "other",
]);

export const LanguageTest = z.object({
  id: id(),
  type: LanguageTestType,
  language: z.enum(["en", "de"]).default("en"),
  overall: z.string().optional(), // strings: "7.5", "C1", "105"
  bands: z
    .object({
      reading: z.string().optional(),
      listening: z.string().optional(),
      writing: z.string().optional(),
      speaking: z.string().optional(),
    })
    .default({}),
  testDate: IsoDate.optional(),
  /** e.g. "Expired — TU X accepts expired, Y does not" */
  notes: z.string().optional(),
});
export type LanguageTest = z.infer<typeof LanguageTest>;

export const WorkExperience = z.object({
  id: id(),
  employer: z.string().optional(),
  role: z.string().optional(),
  location: z.string().optional(),
  country: z.string().optional(),
  period: Period.default({}),
  fullTime: z.boolean().optional(),
  description: z.string().optional(),
});
export type WorkExperience = z.infer<typeof WorkExperience>;

export const DocumentLabel = z.enum([
  "degree",
  "transcript",
  "degree_transcript_merged",
  "module_descriptions",
  "cv",
  "language_test",
  "lor",
  "passport",
  "school_certificate",
  "motivation_letter",
  "supplementary_form",
  "other",
]);
export type DocumentLabel = z.infer<typeof DocumentLabel>;

export const DOCUMENT_LABEL_NAMES: Record<DocumentLabel, string> = {
  degree: "Degree certificate",
  transcript: "Transcript",
  degree_transcript_merged: "Degree + transcript (merged)",
  module_descriptions: "Module descriptions",
  cv: "CV",
  language_test: "Language test",
  lor: "Letter of recommendation",
  passport: "Passport",
  school_certificate: "School certificate",
  motivation_letter: "Motivation letter",
  supplementary_form: "Supplementary form",
  other: "Other",
};

/** Metadata only — the blob is stored encrypted in a separate object store. */
export const DocumentMeta = z.object({
  id: id(),
  label: DocumentLabel,
  /** LOR 1..n, School certificate 1..n */
  index: z.number().int().positive().optional(),
  /** motivation letters / supplementary forms are per programme */
  programmeId: z.string().optional(),
  fileName: z.string(),
  mimeType: z.string(),
  language: z.enum(["en", "de", "other"]).default("en"),
  sizeBytes: z.number().int().nonnegative(),
  pageCount: z.number().int().positive().optional(),
  sha256: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type DocumentMeta = z.infer<typeof DocumentMeta>;

export const Programme = z.object({
  id: id(),
  university: z.string(),
  name: z.string(),
  degree: z.string().optional(),
  semester: z.string().optional(), // "WiSe 2027/28"
  portal: z.enum(["uni_assist", "hisinone", "campusonline", "other"]).optional(),
  portalUrl: z.string().url().optional(),
  deadline: IsoDate.optional(),
  opensAt: IsoDate.optional(),
  requiredDocuments: z.array(DocumentLabel).default([]),
  /* facts copied from a listing (DAAD International Programmes); all optional */
  city: z.string().optional(),
  language: z.string().optional(),
  beginning: z.string().optional(),
  duration: z.string().optional(),
  tuition: z.string().optional(),
  semesterContribution: z.string().optional(),
  /** "open" = no NC (no limit on places); "nc" = restricted admission; "unknown" = the listing doesn't say */
  admission: z.enum(["open", "nc", "unknown"]).optional(),
  admissionNote: z.string().optional(),
  academicRequirements: z.string().optional(),
  languageRequirements: z.string().optional(),
  applicationPeriods: z.string().optional(),
  website: z.string().optional(),
  contactEmail: z.string().optional(),
  notes: z.string().optional(),
  source: z.enum(["manual", "daad"]).optional(),
  sourceId: z.string().optional(),
  sourceUrl: z.string().optional(),
  addedAt: IsoDate.optional(),
});
export type Programme = z.infer<typeof Programme>;

/** User-provided free text per programme (AI drafting = phase 2). */
export const ProgrammeText = z.object({
  id: id(),
  programmeId: z.string(),
  /** field label as seen on the portal, e.g. "Why this programme?" */
  question: z.string(),
  answer: z.string(),
  maxChars: z.number().int().positive().optional(),
});
export type ProgrammeText = z.infer<typeof ProgrammeText>;

/** Portal accounts. The password lives only inside the encrypted vault (and Chrome's password manager). */
export const Account = z
  .object({
    id: id(),
    portal: z.string(), // hostname, e.g. "my.uni-assist.de"
    username: z.string().optional(),
    email: z.string().optional(),
    password: z.string().optional(),
    passwordGenerated: z.boolean().optional(),
    createdAt: IsoDate.optional(),
    applicantNumber: z.string().optional(),
    notes: z.string().optional(),
  })
  .strict();
export type Account = z.infer<typeof Account>;

export const ApplicationStatus = z.enum([
  "planned",
  "in_progress",
  "ready_to_submit",
  "submitted",
  "paid",
  "under_review",
  "admitted",
  "rejected",
  "withdrawn",
]);

export const Application = z.object({
  id: id(),
  programmeId: z.string(),
  accountId: z.string().optional(),
  status: ApplicationStatus.default("planned"),
  submittedAt: IsoDate.optional(),
  feeEur: z.number().optional(),
  applicationNumber: z.string().optional(),
  notes: z.string().optional(),
});
export type Application = z.infer<typeof Application>;

/**
 * AI adapters (phase 2 runtime, configured now).
 * - "applypilot_cloud": our cloud proxy → DeepSeek, rate-limited, Cloud plan only.
 * - BYO providers: user's own key, kept in the encrypted vault, called directly from the extension.
 * Only field labels/options are ever sent for mapping — never profile values or documents
 * unless the user explicitly triggers letter drafting.
 */
export const AiProviderKind = z.enum([
  "none",
  "applypilot_cloud",
  "deepseek",
  "openai",
  "anthropic",
  "openai_compatible", // OpenRouter, Groq, LM Studio, etc.
  "ollama",
  "chrome_builtin", // Prompt API, on-device
]);
export type AiProviderKind = z.infer<typeof AiProviderKind>;

export const AiSettings = z.object({
  provider: AiProviderKind.default("none"),
  baseUrl: z.string().url().optional(),
  model: z.string().optional(),
  /** Stored only inside the encrypted vault. */
  apiKey: z.string().optional(),
  useForFieldMapping: z.boolean().default(true),
  useForDrafting: z.boolean().default(false),
});
export type AiSettings = z.infer<typeof AiSettings>;

export const Profile = z.object({
  schemaVersion: z.literal(1).default(1),
  personal: Personal.default({}),
  schools: z.array(School).default([]),
  degrees: z.array(Degree).default([]),
  languageTests: z.array(LanguageTest).default([]),
  work: z.array(WorkExperience).default([]),
  /** Applicant-type answers used on registration pages. */
  applicantType: z
    .object({
      foreignEducation: z.boolean().optional(),
      germanHzb: z.boolean().optional(),
    })
    .default({}),
  updatedAt: z.string().optional(),
});
export type Profile = z.infer<typeof Profile>;

/**
 * Answers ApplyPilot learned by watching the user fill fields it couldn't.
 * Matched by normalised label on any portal next time. Never passwords/captchas/declarations.
 */
export const LearnedAnswer = z.object({
  id: id(),
  label: z.string(), // as seen, e.g. "Pseudonym (artist name)"
  norm: z.string(), // normalised label used for matching
  kind: z.enum(["text", "select"]),
  value: z.string(), // text, or the option text for selects
  hosts: z.array(z.string()).default([]),
  updatedAt: z.string(),
});
export type LearnedAnswer = z.infer<typeof LearnedAnswer>;

/** Everything in the vault (except document blobs). */
export const VaultData = z.object({
  profile: Profile.default({}),
  documents: z.array(DocumentMeta).default([]),
  programmes: z.array(Programme).default([]),
  programmeTexts: z.array(ProgrammeText).default([]),
  accounts: z.array(Account).default([]),
  applications: z.array(Application).default([]),
  learned: z.array(LearnedAnswer).default([]),
  ai: AiSettings.default({}),
  /** ApplyPilot Cloud connection for this browser (device token). */
  cloud: CloudLinkField,
});
export type VaultData = z.infer<typeof VaultData>;

export const emptyVault = (): VaultData => VaultData.parse({});
