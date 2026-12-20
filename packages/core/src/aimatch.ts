/**
 * Prompts and reply parsing for the two AI features. Pure functions; the extension does the I/O.
 *
 * Privacy rule for field matching: the AI sees field LABELS (and a select's option texts, which are
 * the portal's words) plus the NAMES of profile fields the user has filled. Never the values.
 * The extension fills values locally.
 */

export interface MatchField {
  label: string;
  kind: "text" | "select" | "date" | "long";
  options?: string[];
}

export interface MatchKey {
  key: string;
  /** Human description, e.g. "Date of birth" or "University of your latest degree". */
  name: string;
}

export interface AiMessages {
  system: string;
  user: string;
}

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
/** "* Name *" → "Name": portals mark required fields with asterisks on either side. */
export const cleanLabel = (l: string) => l.replace(/^\s*\*\s*|\s*\*\s*$/g, "").trim();

export function buildMatchPrompt(fields: MatchField[], keys: MatchKey[]): AiMessages {
  const system = [
    "You help fill German university application forms (uni-assist, HISinOne and similar).",
    "Match each form field to the ONE applicant-profile field that holds exactly the information the form asks for.",
    "Labels may be German or English. If no profile field clearly fits, answer null. Never guess, never match loosely.",
    'Reply with JSON only: {"matches":[{"field":<field number>,"key":<profile field id or null>}]}',
  ].join("\n");
  const keyLines = keys.map((k) => `- ${k.key}: ${k.name}`).join("\n");
  const fieldLines = fields
    .map((f, i) => {
      const opts = f.kind === "select" && f.options?.length ? `; options: ${f.options.slice(0, 25).map((o) => clip(o, 40)).join(" | ")}` : "";
      return `${i}. "${clip(cleanLabel(f.label), 140)}" (${f.kind}${opts})`;
    })
    .join("\n");
  return { system, user: `Profile fields:\n${keyLines}\n\nForm fields:\n${fieldLines}` };
}

/** Pull the first JSON object out of a model reply (models sometimes wrap it in prose or fences). */
export function parseJsonLoose(text: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const body = fenced ? fenced[1]! : text;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(body.slice(start, end + 1));
  } catch {
    return null;
  }
}

/** Field index → profile key, keeping only valid indices and allowed keys, one field per key. */
export function parseMatchReply(text: string, fieldCount: number, allowed: Set<string>): Map<number, string> {
  const out = new Map<number, string>();
  const parsed = parseJsonLoose(text) as { matches?: { field?: unknown; key?: unknown }[] } | null;
  const used = new Set<string>();
  for (const m of parsed?.matches ?? []) {
    const i = typeof m.field === "number" ? m.field : Number(m.field);
    const k = typeof m.key === "string" ? m.key : null;
    if (!Number.isInteger(i) || i < 0 || i >= fieldCount || !k || !allowed.has(k) || out.has(i)) continue;
    // the same value in two places is fine only for repeat fields (e.g. email + confirm); allow at most twice
    if (used.has(k + "#2")) continue;
    used.add(used.has(k) ? k + "#2" : k);
    out.set(i, k);
  }
  return out;
}

export interface DraftRequestInput {
  /** The question as the portal shows it. */
  question: string;
  maxChars?: number;
  language: "en" | "de";
  programme?: string;
  university?: string;
  /** Only what the user ticked to share, already formatted as short lines. */
  context: string[];
  /** Extra instructions from the user ("mention my thesis on…"). */
  notes?: string;
}

export function buildDraftPrompt(r: DraftRequestInput): AiMessages {
  const limit = r.maxChars ? `Stay under ${r.maxChars} characters including spaces.` : "Keep it under 2,000 characters.";
  const system = [
    "You draft answers for a student's university application. The student will read and edit your draft before using it.",
    "Write in the first person, plainly and specifically. No clichés, no flattery of the university, no invented facts:",
    "use only the information given. If something important is missing, leave a short placeholder in [square brackets].",
    `Write in ${r.language === "de" ? "German" : "English"}. ${limit} Reply with the answer text only.`,
  ].join("\n");
  const parts = [
    `Question on the application form: "${clip(cleanLabel(r.question), 400)}"`,
    r.programme || r.university ? `Programme: ${[r.programme, r.university].filter(Boolean).join(", ")}` : "",
    r.context.length ? `About the student:\n${r.context.map((c) => `- ${clip(c, 300)}`).join("\n")}` : "About the student: (nothing shared)",
    r.notes?.trim() ? `The student adds: ${clip(r.notes.trim(), 800)}` : "",
  ].filter(Boolean);
  return { system, user: parts.join("\n\n") };
}

/** Trim a draft to the portal's limit at a sentence or word boundary. */
export function fitToLimit(text: string, maxChars?: number): string {
  const t = text.trim().replace(/^["“]|["”]$/g, "");
  if (!maxChars || t.length <= maxChars) return t;
  const cut = t.slice(0, maxChars);
  const sentence = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  if (sentence > maxChars * 0.4) return cut.slice(0, sentence + 1);
  const word = cut.lastIndexOf(" ");
  return word > 0 ? cut.slice(0, word) : cut;
}
