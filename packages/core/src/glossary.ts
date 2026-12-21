/**
 * Plain-English help for German portal wording. Used to put a short English line under German
 * labels in the panel ("Rufname — the first name you go by"), with no network and no AI.
 * Anything not covered can still be translated on the device by Chrome's built-in translator.
 */

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/^[\s*]+|[\s*:]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

// Order matters: specific before general. Each entry: pattern on the German label → English help.
const TERMS: [RegExp, string][] = [
  [/datenschutz/, "Privacy notice: you confirm you've read how the university handles your data. Read it and tick it yourself."],
  [/(einwillig|zustimm|einverstanden)/, "Consent: you agree to something on this page. Read it and decide yourself."],
  [/(versicher|erklär)\w* .*(wahrheit|richtig|vollständig)|eidesstattlich/, "Declaration: you confirm your answers are true and complete. Read it and tick it yourself."],
  [/sicherheitsabfrage|sicherheitscode|prüfcode/, "Security question (captcha): proves you're a person. Answer it yourself."],
  [/(e-?mail|mail).*(wiederhol|bestätig)/, "Repeat email"],
  [/passwort.*(wiederhol|bestätig)|kennwort.*(wiederhol|bestätig)/, "Repeat password"],
  [/^(passwort|kennwort)$/, "Password"],
  [/benutzer(kennung|name)/, "Username"],
  [/alle vornamen/, "All first names, exactly as in your passport"],
  [/^rufname$/, "First name: the given name you go by"],
  [/^vornamen?$/, "First name(s)"],
  [/^(nachname|familienname|name)$/, "Surname (family name)"],
  [/geburtsname/, "Birth name: surname at birth, if it has changed"],
  [/namenszusatz/, "Name prefix, e.g. 'von' (leave empty if you have none)"],
  [/akademischer grad|^titel$/, "Academic title, e.g. Dr. (leave empty if you have none)"],
  [/k(ü|ue)nstlername|ordensname|pseudonym/, "Artist or religious name (leave empty if you have none)"],
  [/^anrede$/, "Form of address (Mr / Ms)"],
  [/geschlecht/, "Gender"],
  [/geburtsdatum|geboren am/, "Date of birth (DD.MM.YYYY)"],
  [/geburtsort/, "Place of birth (city)"],
  [/geburtsland/, "Country of birth"],
  [/2\.? staatsangeh|weitere staatsangeh|zweite staatsangeh/, "Second nationality (leave empty if you have only one)"],
  [/staatsangeh/, "Nationality"],
  [/adresszusatz|c\/o/, "Address extra line: c/o, apartment or room number"],
  [/stra(ß|ss)e und hausnummer|stra(ß|ss)e, hausnummer/, "Street and house number"],
  [/^hausnummer|^hausnr/, "House number"],
  [/^stra(ß|ss)e/, "Street"],
  [/postleitzahl|^plz/, "Postcode"],
  [/^(ort|wohnort|stadt)$/, "City"],
  [/^land$|wohnsitzland|^staat$/, "Country"],
  [/mobil|handy/, "Mobile phone"],
  [/telefon/, "Phone"],
  [/hochschulzugangsberechtigung|^hzb/, "University entrance qualification: your school-leaving certificate (e.g. HSSC/A-levels)"],
  [/abschlussnote|gesamtnote|durchschnittsnote|^note$/, "Final grade"],
  [/studiengang|studienfach/, "Degree programme"],
  [/fachsemester/, "Semester of study (subject)"],
  [/hochschulsemester/, "Total semesters at university"],
  [/abschluss/, "Degree"],
  [/hochschule|universität/, "University"],
  [/sprachnachweis|sprachkenntnisse/, "Proof of language skills"],
  [/lebenslauf/, "CV"],
  [/motivationsschreiben/, "Motivation letter"],
  [/zeugnis/, "Certificate / transcript"],
  [/beglaubigt/, "Certified copy"],
  [/bewerbungsfrist|bewerbungsschluss/, "Application deadline"],
  [/zulassungsfrei/, "No NC: admission isn't limited by places"],
  [/zulassungsbeschr(ä|ae)nkt/, "NC: places are limited"],
  [/wintersemester|^wise/, "Winter semester (starts October)"],
  [/sommersemester|^sose/, "Summer semester (starts April)"],
  [/registrier/, "Register (create the account). You press this yourself."],
  [/absenden|abschicken|einreichen/, "Submit. You press this yourself."],
  [/speichern/, "Save"],
  [/hochladen/, "Upload"],
];

const GERMAN_HINT = /[äöüß]|\b(der|die|das|und|oder|ich|sie|ihre?|bitte|für|nicht|mit|zum|zur|des|dem|den|ein|eine|wiederholen|angaben)\b/i;

/** Short English help for a German label (the terms are German words, so a match means German). */
export function explainGerman(label: string): string | undefined {
  const t = norm(label);
  if (!t) return undefined;
  return TERMS.find(([rx]) => rx.test(t))?.[1];
}

/** Rough check: does this text read as German? (decides whether to offer Chrome's translator) */
export function looksGerman(text: string): boolean {
  const t = norm(text);
  return GERMAN_HINT.test(t) || !!explainGerman(t);
}
