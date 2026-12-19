import { describe, expect, it } from "vitest";
import { extractProfile, parseAnyDate, type Hit } from "../src/extract";

const get = (hits: Hit[], k: Hit["key"]) => hits.find((h) => h.key === k)?.value;

const CV = `ALI RAZA KHAN
Lahore, Pakistan | ali.khan@mail.com | +92 300 1234567
linkedin.com/in/alikhan

Personal details
Date of Birth: 14 March 2001
Nationality: Pakistani
Place of birth: Lahore

Education
University of the Punjab, Lahore (2019 – 2023)
Bachelor of Science in Computer Science
CGPA: 3.52 / 4.00

Experience
Software Engineer, Acme Labs (2023 – present)`;

const TRANSCRIPT = `UNIVERSITY OF THE PUNJAB
Transcript of Academic Record
Name: ALI RAZA KHAN
Degree: BS Computer Science
Total Credit Hours: 136
CGPA 3.52 out of 4.00
Date of Result Declaration: 30/06/2023`;

const IELTS = `IELTS Test Report Form  Academic
Candidate name: KHAN ALI
Test Date 12/02/2024
Listening 8.0 Reading 7.5 Writing 6.5 Speaking 7.0
Overall Band Score 7.5`;

describe("parseAnyDate", () => {
  it.each([
    ["14.03.2001", "2001-03-14"],
    ["14/03/2001", "2001-03-14"],
    ["2001-03-14", "2001-03-14"],
    ["14 March 2001", "2001-03-14"],
    ["March 14, 2001", "2001-03-14"],
    ["14-MAR-2001", "2001-03-14"],
    ["1st Juli 2020", "2020-07-01"],
  ])("%s", (inp, out) => expect(parseAnyDate(inp)).toBe(out));
  it("rejects nonsense", () => {
    expect(parseAnyDate("31.02.2001")).toBeNull();
    expect(parseAnyDate("Foo 3 2001")).toBeNull();
  });
});

describe("extractProfile", () => {
  const hits = extractProfile([
    { fileName: "IELTS.pdf", label: "language_test", text: IELTS },
    { fileName: "Transcript.pdf", label: "transcript", text: TRANSCRIPT },
    { fileName: "CV_Ali_Khan.pdf", label: "cv", text: CV },
  ]);

  it("reads identity from the CV first", () => {
    expect(get(hits, "firstNames")).toBe("Ali Raza");
    expect(get(hits, "lastName")).toBe("Khan");
    expect(get(hits, "email")).toBe("ali.khan@mail.com");
    expect(get(hits, "phone")).toBe("+92 300 1234567");
    expect(get(hits, "dateOfBirth")).toBe("2001-03-14");
    expect(get(hits, "nationality")).toBe("Pakistani");
    expect(get(hits, "placeOfBirth")).toBe("Lahore");
    expect(hits.find((h) => h.key === "email")?.source).toBe("CV_Ali_Khan.pdf");
  });

  it("reads studies", () => {
    expect(get(hits, "institution")).toMatch(/University of the Punjab/);
    expect(get(hits, "degreeType")).toBe("Bachelor of Science");
    expect(get(hits, "subject")).toBe("Computer Science");
    expect(get(hits, "grade")).toBe("3.52");
    expect(get(hits, "scaleMax")).toBe("4.00");
    expect(get(hits, "credits")).toBe("136");
    expect(get(hits, "graduationDate")).toBe("2023-06-30");
  });

  it("reads the IELTS report", () => {
    expect(get(hits, "langTest")).toBe("ielts_academic");
    expect(get(hits, "langOverall")).toBe("7.5");
    expect(get(hits, "langListening")).toBe("8.0");
    expect(get(hits, "langWriting")).toBe("6.5");
    expect(get(hits, "langDate")).toBe("2024-02-12");
  });

  it("never takes the name from a test report, whatever the upload order", () => {
    const h = extractProfile([{ fileName: "IELTS.pdf", label: "language_test", text: IELTS }]);
    expect(get(h, "firstNames")).toBeUndefined();
    expect(get(h, "lastName")).toBeUndefined();
  });

  it("returns nothing it can't find (no invented values)", () => {
    const h = extractProfile([{ fileName: "x.pdf", label: "other", text: "Hello world" }]);
    expect(h).toEqual([]);
  });
});
