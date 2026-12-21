import { describe, expect, it } from "vitest";
import { explainGerman, looksGerman } from "../src/glossary";

describe("German help", () => {
  it.each([
    ["* Rufname", "First name: the given name you go by"],
    ["* Alle Vornamen (gem. Personalausweis)", "All first names, exactly as in your passport"],
    ["2. Staatsangehörigkeit (Land)", "Second nationality (leave empty if you have only one)"],
    ["* Staatsangehörigkeit (Land)", "Nationality"],
    ["* E-Mail wiederholen", "Repeat email"],
    ["Adresszusatz (c/o, Zimmernummer)", "Address extra line: c/o, apartment or room number"],
    ["* Antwort auf Sicherheitsabfrage", "Security question (captcha): proves you're a person. Answer it yourself."],
  ])("%s", (de, en) => expect(explainGerman(de)).toBe(en));
  it("the privacy checkbox", () =>
    expect(explainGerman("* Ich habe die am Anfang dieser Seite aufgeführten Hinweise zum Datenschutz gelesen und verstanden")).toMatch(/^Privacy notice/));
  it("English labels get nothing", () => {
    for (const l of ["Email", "First name", "Nationality", "Privacy policy", "University", "Password"]) expect(explainGerman(l)).toBeUndefined();
  });
  it("detects German for the translator", () => {
    expect(looksGerman("Bitte beschreiben Sie Ihre Motivation für den Studiengang")).toBe(true);
    expect(looksGerman("Why do you want to study here?")).toBe(false);
  });
});
