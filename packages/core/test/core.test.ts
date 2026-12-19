import { describe, expect, it } from "vitest";
import {
  classifyControl,
  dmyToIso,
  emptyVault,
  formatGermanGrade,
  formatPeriod,
  germanGrade,
  isDeclaration,
  isoToDmy,
  isoToGerman,
  parsePeriod,
  truncate,
  Account,
  aiSettingsValid,
} from "../src";

describe("german grade (modified Bavarian)", () => {
  it("converts a 4.0 CGPA scale with 2.0 passing", () => {
    // 1 + 3*(4-3.5)/(4-2) = 1.75 → truncated 1.7
    expect(germanGrade(3.5, 4, 2)).toBeCloseTo(1.75);
    expect(formatGermanGrade(3.5, 4, 2)).toBe("1.7");
    expect(formatGermanGrade(3.5, 4, 2, 3)).toBe("1.750");
  });
  it("handles percentage scales", () => {
    // 1 + 3*(100-75)/(100-50) = 2.5
    expect(formatGermanGrade(75, 100, 50)).toBe("2.5");
  });
  it("handles lower-is-better scales", () => {
    // best 1, worst passing 4 → identity-ish
    expect(germanGrade(2, 1, 4)).toBeCloseTo(2);
  });
  it("clamps to 1..4", () => {
    expect(germanGrade(4.2, 4, 2)).toBe(1);
    expect(germanGrade(1.5, 4, 2)).toBe(4);
  });
  it("truncates instead of rounding and survives float error", () => {
    expect(truncate(2.39)).toBe(2.3);
    expect(truncate(2.3)).toBe(2.3);
    expect(truncate(1 + (3 * 0.4) / 3)).toBe(1.4);
  });
  it("rejects degenerate scales", () => {
    expect(() => germanGrade(3, 4, 4)).toThrow();
  });
});

describe("dates", () => {
  it("parses MM/YYYY ranges", () => {
    expect(parsePeriod("09/2015 - 06/2019")).toEqual({ from: { month: 9, year: 2015 }, to: { month: 6, year: 2019 } });
    expect(parsePeriod("9/2015 – 6/2019")?.to).toEqual({ month: 6, year: 2019 });
    expect(parsePeriod("10/2020 bis 03/2024")?.from).toEqual({ month: 10, year: 2020 });
    expect(parsePeriod("09/2023")).toEqual({ from: { month: 9, year: 2023 }, to: null });
  });
  it("rejects invalid ranges", () => {
    expect(parsePeriod("13/2015 - 06/2019")).toBeNull();
    expect(parsePeriod("06/2019 - 09/2015")).toBeNull();
    expect(parsePeriod("garbage")).toBeNull();
  });
  it("formats periods uni-assist style", () => {
    expect(formatPeriod("09/2015", "06/2019")).toBe("09/2015 - 06/2019");
  });
  it("splits ISO into D/M/Y dropdown parts and validates", () => {
    expect(isoToDmy("2019-06-30")).toEqual({ day: 30, month: 6, year: 2019 });
    expect(isoToDmy("2019-02-30")).toBeNull();
    expect(dmyToIso("1.7.2019")).toBe("2019-07-01");
    expect(dmyToIso("31/04/2019")).toBeNull();
    expect(isoToGerman("2019-07-01")).toBe("01.07.2019");
  });
});

describe("submit / declaration denylist", () => {
  const forbidden: [string, string][] = [
    ["Submit", "submit"],
    ["Submit application", "submit"],
    ["Bewerbung abschicken", "submit"],
    ["Absenden", "submit"],
    ["Antrag verbindlich einreichen", "submit"],
    ["Choose payment option", "payment"],
    ["Jetzt bezahlen", "payment"],
    ["Pay €75", "payment"],
    ["Zahlungspflichtig bestellen", "payment"],
    ["Create account", "create_account"],
    ["Registrieren", "create_account"],
    ["Bewerberkonto anlegen", "create_account"],
    ["Registrierung abschließen", "create_account"],
  ];
  it.each(forbidden)("blocks %s", (text, kind) => {
    expect(classifyControl(text)).toBe(kind);
  });

  it.each(["Next", "Weiter", "Save", "Speichern und weiter", "Back", "Add to selection", "Upload", "Send verification email again"])(
    "allows %s",
    (text) => {
      expect(classifyControl(text)).toBeNull();
    },
  );

  it.each([
    "I confirm that all information is correct",
    "I accept the terms and conditions",
    "Ich versichere, dass meine Angaben wahrheitsgemäß sind",
    "Ich habe die Datenschutzerklärung gelesen",
    "Einwilligung zur Datenverarbeitung",
    "I have read the privacy policy",
  ])("flags declaration: %s", (t) => {
    expect(isDeclaration(t)).toBe(true);
  });

  it.each(["Completed", "German university entrance qualification (HZB)?", "Foreign education"])("does not flag %s", (t) => {
    expect(isDeclaration(t)).toBe(false);
  });
});

describe("schema", () => {
  it("builds an empty vault", () => {
    const v = emptyVault();
    expect(v.profile.personal.preferredLanguage).toBe("en");
    expect(v.ai.provider).toBe("none");
  });
  it("accounts reject unknown fields", () => {
    expect(() => Account.parse({ id: "a", portal: "my.uni-assist.de", pin: "x" })).toThrow();
  });
  it("requires a key for BYO providers", () => {
    expect(aiSettingsValid({ provider: "deepseek", useForFieldMapping: true, useForDrafting: false })).toBe(false);
    expect(aiSettingsValid({ provider: "applypilot_cloud", useForFieldMapping: true, useForDrafting: false })).toBe(true);
  });
});
