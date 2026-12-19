import { describe, expect, it } from "vitest";
import { generatePassword, meetsBasicPolicy, rulesFromText, normLabel, parseDateInput, splitStreet, wordKey, dateFormatFor, formatDate, matchCountryOption, matchField, matchWordOption, GENDER_WORDS, resolveCountry } from "../src";

// Labels taken from the real Uni Bamberg HISinOne self-registration form
const BAMBERG: [string, string, string | undefined, string | undefined][] = [
  ["Applicant ID (BID)", "text", undefined, "external_login"],
  ["Applicant authentication number (BAN)", "password", undefined, "password"],
  ["* Surname", "text", "lastName", undefined],
  ["* First name", "text", "firstNames", undefined],
  ["* Gender", "select", "gender", undefined],
  ["Academic degree", "select", "academicTitle", undefined],
  ["Pseudonym (artist name)", "text", undefined, undefined],
  ["* Date of birth", "text", "dateOfBirth", undefined],
  ["* Place of birth", "text", "placeOfBirth", undefined],
  ["Country of birth", "select", "countryOfBirth", undefined],
  ["Birth name", "text", "birthName", undefined],
  ["* Nationality (country)", "select", "nationality", undefined],
  ["Second nationality (country)", "select", "secondNationality", undefined],
  ["* Country", "select", "addressCountry", undefined],
  ["Address addition (c/o, room number)", "text", "addressAddition", undefined],
  ["* Street and house number", "text", "streetAndNumber", undefined],
  ["* Postcode", "text", "postalCode", undefined],
  ["* City", "text", "city", undefined],
  ["Phone", "text", "phone", undefined],
  ["Mobile Phone", "text", "mobile", undefined],
  ["* E-mail", "text", "email", undefined],
  ["* Repeat e-mail", "text", "emailRepeat", undefined],
  ["* Password", "password", undefined, "password"],
  ["* Repeat password", "password", undefined, "password"],
  ["* Response to the security question", "text", undefined, "captcha"],
  ["* I have read and understood the data protection information", "checkbox", undefined, "declaration"],
];

describe("Bamberg HISinOne registration labels", () => {
  it.each(BAMBERG)("%s", (label, kind, key, blocked) => {
    const r = matchField(label, kind as never);
    expect(r.key).toBe(key);
    expect(r.blocked).toBe(blocked);
  });
});

describe("German labels", () => {
  it.each([
    ["Nachname", "lastName"],
    ["Vorname(n)", "firstNames"],
    ["Geburtsdatum", "dateOfBirth"],
    ["Geburtsort", "placeOfBirth"],
    ["Geburtsland", "countryOfBirth"],
    ["Staatsangehörigkeit", "nationality"],
    ["Weitere Staatsangehörigkeit", "secondNationality"],
    ["Straße und Hausnummer", "streetAndNumber"],
    ["PLZ", "postalCode"],
    ["Wohnort", "city"],
    ["E-Mail wiederholen", "emailRepeat"],
    ["Anrede", "salutation"],
    ["Geschlecht", "gender"],
  ])("%s", (label, key) => expect(matchField(label, "text").key).toBe(key));
  it("blocks Sicherheitsfrage and Datenschutz", () => {
    expect(matchField("Antwort auf die Sicherheitsfrage", "text").blocked).toBe("captcha");
    expect(matchField("Ich habe die Datenschutzerklärung gelesen", "checkbox").blocked).toBe("declaration");
  });
});

describe("countries", () => {
  it("resolves free text", () => {
    expect(resolveCountry("Pakistani")).toBe("PK");
    expect(resolveCountry("Pakistan")).toBe("PK");
    expect(resolveCountry("Deutschland")).toBe("DE");
    expect(resolveCountry("in")).toBe("IN");
    expect(resolveCountry("Narnia")).toBeNull();
  });
  it("matches portal option texts", () => {
    const opts = ["", "Afghanistan", "Germany", "India", "Iran", "Pakistan, (Isl. Rep.)", "United States of America", "Korea (Republic of)"];
    expect(matchCountryOption("PK", opts)).toBe(5);
    expect(matchCountryOption("DE", opts)).toBe(2);
    expect(matchCountryOption("US", opts)).toBe(6);
    expect(matchCountryOption("IR", opts)).toBe(4);
    expect(matchCountryOption("FR", opts)).toBe(-1);
    expect(matchCountryOption("DE", ["", "Deutschland", "Pakistan"])).toBe(1);
  });
});

describe("dates + options", () => {
  it("formats by placeholder", () => {
    expect(formatDate("2001-03-14", dateFormatFor("mm/dd/yyyy", "text", "en"))).toBe("03/14/2001");
    expect(formatDate("2001-03-14", dateFormatFor("TT.MM.JJJJ", "text", "de"))).toBe("14.03.2001");
    expect(formatDate("2001-03-14", dateFormatFor("", "date", "en"))).toBe("2001-03-14");
  });
  it("picks gender options in EN and DE", () => {
    expect(matchWordOption(GENDER_WORDS.male!, ["", "female", "male", "diverse"])).toBe(2);
    expect(matchWordOption(GENDER_WORDS.female!, ["", "männlich", "weiblich"])).toBe(2);
  });
});

describe("learning helpers", () => {
  it("normalises labels", () => {
    expect(normLabel("* Pseudonym (artist name)")).toBe("pseudonym artist name");
    expect(normLabel("Künstlername (optional)")).toBe("kunstlername");
  });
  it("parses typed dates back", () => {
    expect(parseDateInput("01/18/2001", "mdy")).toBe("2001-01-18");
    expect(parseDateInput("18.01.2001", "dmy-dot")).toBe("2001-01-18");
    expect(parseDateInput("02/30/2001", "mdy")).toBeNull();
  });
  it("splits street and number", () => {
    expect(splitStreet("Canal View Road 12")).toEqual({ street: "Canal View Road", houseNumber: "12" });
    expect(splitStreet("Hauptstr. 5a")).toEqual({ street: "Hauptstr.", houseNumber: "5a" });
    expect(splitStreet("Mall Road")).toEqual({ street: "Mall Road" });
  });
  it("maps option text back to gender", () => {
    expect(wordKey(GENDER_WORDS, "weiblich")).toBe("female");
    expect(wordKey(GENDER_WORDS, "male")).toBe("male");
  });
});

describe("passwords", () => {
  it("meets HISinOne's policy", () => {
    const r = rulesFromText("Your password must be at least 8 characters long and consist of upper and lower case letters as well as at least a digit and a special character.");
    for (let i = 0; i < 50; i++) {
      const p = generatePassword(r);
      expect(meetsBasicPolicy(p)).toBe(true);
      expect(p.length).toBeGreaterThanOrEqual(16);
    }
  });
  it("respects a max length", () => {
    expect(generatePassword(rulesFromText("mindestens 8 Zeichen, maximal 12 Zeichen")).length).toBe(12);
  });
  it("is random", () => {
    expect(generatePassword()).not.toBe(generatePassword());
  });
});
