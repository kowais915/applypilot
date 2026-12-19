import type { DocumentLabel, DocumentMeta } from "@applypilot/core";
import type { Vault } from "./vault/vault";
import { MB, nowIso, uid } from "./files";
import { sha256Hex } from "./vault/crypto";

/** Best-guess label from the file name (and text, when we have it). The user can change it. */
export function guessLabel(name: string, text = ""): DocumentLabel {
  // treat _ - . and digits as separators ("Bachelor_Transcript" must not match "lor")
  const n = ` ${name.toLowerCase().replace(/\.[a-z0-9]+$/, "").replace(/[^a-zäöüß]+/g, " ")} `;
  if (/( lor | lors |recommend|empfehl)/.test(n)) return "lor";
  if (/(transcript|marksheet|zeugnis.*noten)/.test(n)) return /degree|merged/.test(n) ? "degree_transcript_merged" : "transcript";
  if (/(degree|diploma|urkunde)/.test(n)) return "degree";
  if (/(module|course.?desc|modulhandbuch)/.test(n)) return "module_descriptions";
  if (/( cv |resume|lebenslauf)/.test(n)) return "cv";
  if (/(ielts|toefl| pte |duolingo|testdaf|goethe| telc | moi )/.test(n)) return "language_test";
  if (/passport|reisepass/.test(n)) return "passport";
  if (/( ssc | hssc |matric|school|abitur| a level)/.test(n)) return "school_certificate";
  if (/(motivation| sop |statement)/.test(n)) return "motivation_letter";
  // fall back to content
  const t = text.slice(0, 3000).toLowerCase();
  if (/test report form|ielts|toefl/.test(t)) return "language_test";
  if (/transcript|statement of marks|detailed marks/.test(t)) return "transcript";
  if (/letter of recommendation|to whom it may concern|i recommend/.test(t)) return "lor";
  if (/(experience|education|skills)[\s\S]{0,800}(experience|education|skills)/.test(t) && /@/.test(t)) return "cv";
  if (/this is to certify|has been awarded|conferred/.test(t)) return "degree";
  return "other";
}

export async function storeFile(vault: Vault, f: File, text = "", pageCount?: number): Promise<DocumentMeta | null> {
  if (f.size > 50 * MB) return null;
  const bytes = await f.arrayBuffer();
  const id = uid();
  await vault.putBlob(id, bytes);
  const isPdf = f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf");
  return {
    id,
    label: guessLabel(f.name, text),
    fileName: f.name,
    mimeType: f.type || (isPdf ? "application/pdf" : "application/octet-stream"),
    language: /\b(und|der|die|das|zeugnis)\b/i.test(text.slice(0, 2000)) ? "de" : "en",
    sizeBytes: f.size,
    pageCount,
    sha256: await sha256Hex(bytes),
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
}
