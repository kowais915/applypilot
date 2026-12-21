import { describe, expect, it } from "vitest";
import { cleanInstitution, extractProfile, splitAddress } from "../src/extract";

const CV = `AHMED RAZA KHAN
Passport: AB0000000   Date of birth: 03/05/2000     Place of birth: Mardan, Pakistan    Nationality: Pakistani
Phone number: (+92) 3001234567 (Mobile)      Email address: test@example.com         Website:
Address: Post office Mardan Road, 23200, Mardan, Pakistan (Home)
EDUCATION AND TRAINING
24/08/2019 – 21/06/2023 Swabi, Pakistan
BSC IN COMPUTER ENGINEERING Ghulam Ishaq Khan Institute of Engineering Sciences & Technology
Computer architecture, digital systems.
AUSBILDUNG
Bachelor of Science (BSc) in Computer Engineering – Ghulam Ishaq Khan Institute of Engineering Sciences
`;

describe("Europass-style CV", () => {
  const hits = extractProfile([{ fileName: "cv.pdf", label: "cv", text: CV }]);
  const v = (k: string) => hits.find((h) => h.key === k)?.value;
  it("keeps the phone's country code", () => expect(v("phone")).toBe("+92 3001234567"));
  it("splits place and country of birth", () => {
    expect(v("placeOfBirth")).toBe("Mardan");
    expect(v("countryOfBirth")).toBe("PK");
  });
  it("reads the home address, not the email address", () => {
    expect(v("street")).toBe("Post office Mardan Road");
    expect(v("postalCode")).toBe("23200");
    expect(v("city")).toBe("Mardan");
    expect(v("addressCountry")).toBe("PK");
  });
  it("keeps only the school name", () => expect(v("institution")).toBe("Ghulam Ishaq Khan Institute of Engineering Sciences & Technology"));
  it("finds the subject", () => expect(v("subject")).toBe("Computer Engineering"));
});

describe("gender", () => {
  const g = (text: string) => extractProfile([{ fileName: "x.pdf", label: "language_test", text }]).find((h) => h.key === "gender")?.value;
  it("IELTS style", () => expect(g("Date of Birth            03/05/2000        M        Private Candidate")).toBe("male"));
  it("IELTS on its own line", () => expect(g("IELTS Test Report Form\nDate of Birth\nM  Private Candidate")).toBe("male"));
  it("labelled", () => expect(g("Sex: F")).toBe("female"));
  it("absent", () => expect(g("Listening 7.0 Reading 6.5")).toBeUndefined());
});

describe("helpers", () => {
  it("cleanInstitution", () => {
    expect(cleanInstitution("Bachelor of Science (BSc) in Computer Engineering – Ghulam Ishaq Khan Institute of Engineering Sciences")).toBe("Ghulam Ishaq Khan Institute of Engineering Sciences");
    expect(cleanInstitution("University of the Punjab, Lahore (2019 – 2023)")).toBe("University of the Punjab, Lahore");
  });
  it("splitAddress", () => {
    expect(splitAddress("Musterstraße 5, 10115 Berlin, Germany")).toEqual({ street: "Musterstraße 5", postalCode: "10115", city: "Berlin", country: "DE" });
    expect(splitAddress("somewhere nice")).toBeNull();
  });
});

import { matchField } from "../src/fieldmap";
describe("Greifswald HISinOne labels", () => {
  const k = (l: string) => (matchField(l, "text") as { key?: string }).key;
  it("2. Staatsangehörigkeit is the second nationality", () => expect(k("2. Staatsangehörigkeit (Land)")).toBe("secondNationality"));
  it("Staatsangehörigkeit is the nationality", () => expect(k("* Staatsangehörigkeit (Land)")).toBe("nationality"));
  it("Rufname is the first name", () => expect(k("* Rufname")).toBe("firstNames"));
  it("Alle Vornamen is the first names", () => expect(k("* Alle Vornamen (gem. Personalausweis)")).toBe("firstNames"));
});
