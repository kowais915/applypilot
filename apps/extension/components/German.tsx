import { useState } from "react";
import { explainGerman, looksGerman } from "@applypilot/core";

/* Chrome's on-device Translator API (Chrome 138+). Nothing leaves the computer. */
type TranslatorT = { translate: (s: string) => Promise<string> };
type TranslatorApi = {
  availability: (o: { sourceLanguage: string; targetLanguage: string }) => Promise<"available" | "downloadable" | "downloading" | "unavailable">;
  create: (o: { sourceLanguage: string; targetLanguage: string }) => Promise<TranslatorT>;
};
const api = (globalThis as unknown as { Translator?: TranslatorApi }).Translator;
let translator: Promise<TranslatorT> | null = null;
const cache = new Map<string, string>();

async function translate(text: string): Promise<string | null> {
  if (!api) return null;
  if (cache.has(text)) return cache.get(text)!;
  try {
    if ((await api.availability({ sourceLanguage: "de", targetLanguage: "en" })) === "unavailable") return null;
    translator ??= api.create({ sourceLanguage: "de", targetLanguage: "en" }); // must run in the click (may download a language pack)
    const out = await (await translator).translate(text);
    cache.set(text, out);
    return out;
  } catch {
    translator = null;
    return null;
  }
}

/**
 * A label from the page, with a short English line under it when it's German: from the built-in
 * glossary when it knows the term, otherwise a "Translate" link (on-device).
 */
export function German({ text, className }: { text: string; className?: string }) {
  const help = explainGerman(text);
  const [tr, setTr] = useState<string | null | "busy">(cache.get(text) ?? null);
  const canTranslate = !help && !!api && looksGerman(text);
  return (
    <span className={className}>
      {text}
      {help && <span className="block text-[11.5px] font-normal text-muted">{help}</span>}
      {canTranslate &&
        (typeof tr === "string" && tr !== "busy" ? (
          <span className="block text-[11.5px] font-normal italic text-muted">{tr}</span>
        ) : (
          <button
            type="button"
            className="block text-[11.5px] font-normal text-muted underline"
            disabled={tr === "busy"}
            onClick={() => {
              setTr("busy");
              void translate(text).then((r) => setTr(r ?? null));
            }}
          >
            {tr === "busy" ? "Translating…" : "Translate to English"}
          </button>
        ))}
    </span>
  );
}
