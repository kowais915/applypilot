import type { AiProviderKind, AiSettings } from "./schema";

/**
 * AI adapter contract (runtime lands in phase 2).
 * The generic filler asks an adapter to map *labels* to profile paths; it never sends values.
 */

export interface FieldDescriptor {
  key: string; // opaque id assigned by the content script
  label: string;
  type: string; // input type / "select" / "textarea" / "file"
  options?: string[];
  context?: string; // fieldset legend / section heading
}

export interface FieldMapping {
  key: string;
  profilePath: string | null; // e.g. "personal.dateOfBirth", null = no match
  confidence: number; // 0..1
}

export interface DraftRequest {
  programme: string;
  university: string;
  question: string;
  maxChars?: number;
  /** User explicitly chose what to share for drafting. */
  sharedContext: string;
}

export interface AiAdapter {
  readonly kind: AiProviderKind;
  mapFields(fields: FieldDescriptor[], profilePaths: string[]): Promise<FieldMapping[]>;
  draft?(req: DraftRequest): Promise<string>;
}

export interface ProviderPreset {
  kind: AiProviderKind;
  name: string;
  defaultBaseUrl?: string;
  defaultModel?: string;
  needsKey: boolean;
  plan: "free" | "cloud";
  note: string;
}

export const AI_PROVIDERS: ProviderPreset[] = [
  { kind: "none", name: "Off (rules only)", needsKey: false, plan: "free", note: "Heuristic matching with the EN/DE dictionary." },
  {
    kind: "applypilot_cloud",
    name: "ApplyPilot Cloud (DeepSeek)",
    needsKey: false,
    plan: "cloud",
    note: "Included in Cloud. Rate-limited per account. Only field labels are sent.",
  },
  { kind: "deepseek", name: "DeepSeek (your key)", defaultBaseUrl: "https://api.deepseek.com", defaultModel: "deepseek-chat", needsKey: true, plan: "free", note: "Your key, stored encrypted on this device." },
  { kind: "openai", name: "OpenAI (your key)", defaultBaseUrl: "https://api.openai.com/v1", needsKey: true, plan: "free", note: "Your key, stored encrypted on this device." },
  { kind: "anthropic", name: "Anthropic (your key)", defaultBaseUrl: "https://api.anthropic.com", needsKey: true, plan: "free", note: "Your key, stored encrypted on this device." },
  { kind: "openai_compatible", name: "OpenAI-compatible endpoint", needsKey: true, plan: "free", note: "OpenRouter, Groq, LM Studio, vLLM…" },
  { kind: "ollama", name: "Ollama (local)", defaultBaseUrl: "http://localhost:11434", needsKey: false, plan: "free", note: "Runs on your machine." },
  { kind: "chrome_builtin", name: "Chrome built-in AI", needsKey: false, plan: "free", note: "On-device Prompt API where available." },
];

export function presetFor(kind: AiProviderKind): ProviderPreset {
  return AI_PROVIDERS.find((p) => p.kind === kind) ?? AI_PROVIDERS[0]!;
}

export function aiSettingsValid(s: AiSettings): boolean {
  const p = presetFor(s.provider);
  if (p.needsKey && !s.apiKey) return false;
  if (s.provider === "openai_compatible" && !s.baseUrl) return false;
  // these have no sensible default model; the user names one
  if (["openai", "anthropic", "openai_compatible", "ollama"].includes(s.provider) && !s.model) return false;
  return true;
}
