import { describe, expect, it } from "vitest";
import { buildDraftPrompt, buildMatchPrompt, fitToLimit, parseJsonLoose, parseMatchReply } from "../src";

describe("AI field matching", () => {
  const fields = [
    { label: "* Geburtsort", kind: "text" as const },
    { label: "Hochschule des ersten Abschlusses", kind: "text" as const },
    { label: "Lieblingsfarbe", kind: "select" as const, options: ["Rot", "Blau"] },
  ];
  const keys = [
    { key: "placeOfBirth", name: "Place of birth" },
    { key: "degree.institution", name: "University of the latest degree" },
  ];

  it("sends labels and profile field names, never values", () => {
    const p = buildMatchPrompt(fields, keys);
    expect(p.user).toContain('0. "Geburtsort" (text)');
    expect(p.user).toContain("options: Rot | Blau");
    expect(p.user).toContain("- degree.institution: University of the latest degree");
    expect(p.system).toMatch(/JSON only/);
  });

  it("keeps only valid indices and allowed keys", () => {
    const allowed = new Set(keys.map((k) => k.key));
    const reply = 'Sure! ```json\n{"matches":[{"field":0,"key":"placeOfBirth"},{"field":1,"key":"degree.institution"},{"field":2,"key":"favouriteColour"},{"field":9,"key":"placeOfBirth"},{"field":"1","key":null}]}\n```';
    const m = parseMatchReply(reply, fields.length, allowed);
    expect([...m.entries()]).toEqual([
      [0, "placeOfBirth"],
      [1, "degree.institution"],
    ]);
    expect(parseMatchReply("no idea", 3, allowed).size).toBe(0);
    expect(parseJsonLoose('{"a":1} trailing')).toEqual({ a: 1 });
  });
});

describe("AI drafting", () => {
  it("states the limit, language and only the shared context", () => {
    const p = buildDraftPrompt({ question: "Why this programme?", maxChars: 1000, language: "de", programme: "M.Sc. Data Science", context: ["BSc Computer Science, grade 2.1"] });
    expect(p.system).toMatch(/German/);
    expect(p.system).toMatch(/under 1000 characters/);
    expect(p.user).toContain("BSc Computer Science");
    expect(buildDraftPrompt({ question: "Q", language: "en", context: [] }).user).toContain("nothing shared");
  });

  it("trims drafts to the portal's limit at a sentence end", () => {
    const t = "First sentence here. Second sentence is longer and goes on. Third.";
    expect(fitToLimit(t, 40)).toBe("First sentence here.");
    expect(fitToLimit(t)).toBe(t);
    expect(fitToLimit("“quoted”")).toBe("quoted");
  });
});
