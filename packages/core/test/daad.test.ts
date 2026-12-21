import { describe, expect, it } from "vitest";
import { daadIdFromUrl, daadToProgramme, detectAdmission, nextDeadline, parseDaadPage, parsePeriods, sortByPreference, type DaadPage } from "../src/daad";

const URL = "https://www2.daad.de/deutschland/studienangebote/international-programmes/en/detail/9909/#tab_registration";

const PAGE: DaadPage = {
  id: "9909",
  url: URL,
  title: "Artificial Intelligence",
  subtitle: "Brandenburg University of Technology Cottbus-Senftenberg • Cottbus",
  degreeLine: "Master's degree",
  pairs: [
    { label: "Degree", text: "Master of Science", links: [] },
    { label: "Teaching language", text: "English", links: [] },
    { label: "Programme duration", text: "4 semesters", links: [] },
    { label: "Beginning", text: "Winter semester, Summer semester", links: [] },
    {
      label: "Application periods",
      text: "The following is valid for applicants from: all countries For the winter semester: 15 November - 15 January The following is valid for applicants from: non-EU countries For the summer semester: 15 May - 15 July",
      links: [],
    },
    { label: "More information on application periods", text: "Please find more details on this website.", links: ["https://example.org/dates"] },
    { label: "Tuition fees per semester", text: "No tuition fees", links: [] },
    { label: "Semester contribution", text: "Approx. 330 EUR per semester", links: [] },
    { label: "Academic admission requirements", text: "Bachelor's degree in computer science or a related field. Admission is not restricted (no numerus clausus).", links: [] },
    { label: "Language requirements", text: "IELTS 6.5 or TOEFL iBT 90", links: [] },
    { label: "Submit application via", text: "Please apply via uni-assist.", links: ["https://www.uni-assist.de"] },
    { label: "Course website", text: "Course website", links: ["https://www.b-tu.de/en/ai"] },
    { label: "Contact", text: "Study office", links: ["mailto:ai-master@b-tu.de"] },
  ],
};

describe("DAAD ids", () => {
  it("reads the id from a detail link", () => expect(daadIdFromUrl(URL)).toBe("9909"));
  it("German pages too", () => expect(daadIdFromUrl("/deutschland/studienangebote/international-programmes/de/detail/123/")).toBe("123"));
  it("not from a result page", () => expect(daadIdFromUrl("https://www2.daad.de/deutschland/studienangebote/international-programmes/en/result/?q=ai")).toBeNull());
});

describe("NC", () => {
  it("no NC", () => expect(detectAdmission("Admission is not restricted (no numerus clausus).").admission).toBe("open"));
  it("open admission", () => expect(detectAdmission("Open admission for all qualified applicants").admission).toBe("open"));
  it("zulassungsfrei", () => expect(detectAdmission("Der Studiengang ist zulassungsfrei.").admission).toBe("open"));
  it("NC", () => expect(detectAdmission("Restricted admission (NC). A limited number of places is available.").admission).toBe("nc"));
  it("limited places", () => expect(detectAdmission("Places are limited to 30 students per year.").admission).toBe("nc"));
  it("DAAD's admission mode wording", () => {
    expect(detectAdmission("Admission modus: Without admission restriction").admission).toBe("open");
    expect(detectAdmission("Admission modus: With admission restriction").admission).toBe("nc");
  });
  it("says nothing → unknown, never a guess", () => expect(detectAdmission("Bachelor's degree in computer science").admission).toBe("unknown"));
  it("quotes the whole sentence", () =>
    expect(detectAdmission("Academic admission requirements: Bachelor's degree. Admission is not restricted (no numerus clausus). IELTS 6.5").evidence).toBe("Admission is not restricted (no numerus clausus)."));
});

describe("application periods", () => {
  const periods = parsePeriods(PAGE.pairs[4]!.text);
  it("splits groups and semesters", () => {
    expect(periods).toHaveLength(2);
    expect(periods[0]).toMatchObject({ semester: "winter", who: "all countries", opens: { d: 15, m: 11 }, deadline: { d: 15, m: 1 } });
    expect(periods[1]).toMatchObject({ semester: "summer", who: "non-EU countries", deadline: { d: 15, m: 7 } });
  });
  it("in December the next deadline is 15 January for the winter intake", () => {
    expect(nextDeadline(periods, "2026-12-21")).toEqual({ opensAt: "2026-11-15", deadline: "2027-01-15", semester: "WiSe 2027/28" });
  });
  it("in February it moves on to the summer intake", () => {
    expect(nextDeadline(periods, "2027-02-01")).toEqual({ opensAt: "2027-05-15", deadline: "2027-07-15", semester: "SoSe 2028" });
  });
  it("'until' wording", () => {
    expect(nextDeadline(parsePeriods("all countries For the summer semester: until 30 November"), "2026-10-01")).toMatchObject({ deadline: "2026-11-30", semester: "SoSe 2027" });
  });
  it("non-EU dates win over all-countries dates for the same intake", () => {
    const p = parsePeriods("The following is valid for applicants from: all countries For the winter semester: 1 April - 15 July The following is valid for applicants from: non-EU countries For the winter semester: 1 February - 31 March");
    expect(nextDeadline(p, "2027-01-10")).toMatchObject({ deadline: "2027-03-31" });
  });
  it("German wording", () => {
    const p = parsePeriods("Folgendes gilt für Bewerber aus: allen Staaten Für das Wintersemester: 1. Mai - 15. Juli");
    expect(nextDeadline(p, "2027-03-01")).toMatchObject({ opensAt: "2027-05-01", deadline: "2027-07-15" });
  });
});

describe("whole page", () => {
  const p = parseDaadPage(PAGE, "2026-12-21");
  it("names", () => {
    expect(p).toMatchObject({ university: "Brandenburg University of Technology Cottbus-Senftenberg", city: "Cottbus", name: "Artificial Intelligence", degree: "Master's degree" });
  });
  it("facts", () => {
    expect(p).toMatchObject({ language: "English", duration: "4 semesters", tuition: "No tuition fees", semesterContribution: "Approx. 330 EUR per semester", languageRequirements: "IELTS 6.5 or TOEFL iBT 90" });
  });
  it("admission, deadline and where to apply", () => {
    expect(p.admission).toBe("open");
    expect(p).toMatchObject({ deadline: "2027-01-15", semester: "WiSe 2027/28", applyVia: "uni_assist", portalUrl: "https://my.uni-assist.de/" });
  });
  it("links", () => expect(p).toMatchObject({ website: "https://www.b-tu.de/en/ai", contactEmail: "ai-master@b-tu.de" }));
  it("university portal instead of uni-assist", () => {
    const q = parseDaadPage({ ...PAGE, pairs: PAGE.pairs.map((x) => (x.label === "Submit application via" ? { label: x.label, text: "Online application portal of the university", links: ["https://campus.tum.de/tumonline/"] } : x)) }, "2026-12-21");
    expect(q).toMatchObject({ applyVia: "portal", portalUrl: "https://campus.tum.de/tumonline/" });
  });
});

describe("current DAAD layout (TU Ilmenau RCSE)", () => {
  const p = parseDaadPage(
    {
      id: "4092",
      url: "https://www2.daad.de/deutschland/studienangebote/international-programmes/en/detail/4092/",
      title: "Research in Computer & Systems Engineering (RCSE)",
      subtitle: "Technische Universität Ilmenau • Ilmenau",
      pairs: [
        { label: "Academic admission requirements", text: "Bachelor's degree in computer science or computer engineering comprising at least six semesters (180 credits) from a university", links: [] },
        { label: "German language skills", text: "No minimum language level required", links: [] },
        { label: "English language skills", text: "C1 required, please provide an official language certificate", links: [] },
        { label: "Course website", text: "Course website", links: ["https://www.tu-ilmenau.de/rcse"] },
      ],
    },
    "2026-12-21",
  );
  it("names", () => expect(p).toMatchObject({ university: "Technische Universität Ilmenau", city: "Ilmenau", name: "Research in Computer & Systems Engineering (RCSE)" }));
  it("both language rows", () => expect(p.languageRequirements).toBe("German: No minimum language level required · English: C1 required, please provide an official language certificate"));
  it("website from the contact box", () => expect(p.website).toBe("https://www.tu-ilmenau.de/rcse"));
  it("no NC claim when the page has none", () => expect(p.admission).toBe("unknown"));
});

describe("into the Tracker", () => {
  const p = parseDaadPage(PAGE, "2026-12-21");
  it("new programme", () => {
    const prog = daadToProgramme(p, undefined, () => "new1");
    expect(prog).toMatchObject({ id: "new1", source: "daad", sourceId: "9909", portal: "uni_assist", deadline: "2027-01-15", admission: "open" });
  });
  it("adding again keeps what the user changed", () => {
    const mine = { ...daadToProgramme(p, undefined, () => "x"), name: "AI (my top pick)", deadline: "2027-01-10" };
    const again = daadToProgramme(p, mine, () => "y");
    expect(again).toMatchObject({ id: "x", name: "AI (my top pick)", deadline: "2027-01-10" });
  });
  it("no NC first, then soonest deadline", () => {
    const list = sortByPreference([
      { id: "a", admission: "nc" as const, deadline: "2027-01-01" },
      { id: "b", admission: "unknown" as const, deadline: "2027-01-01" },
      { id: "c", admission: "open" as const, deadline: "2027-03-01" },
      { id: "d", admission: "open" as const, deadline: "2027-02-01" },
    ]);
    expect(list.map((x) => x.id)).toEqual(["d", "c", "b", "a"]);
  });
});
