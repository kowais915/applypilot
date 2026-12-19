import { resolveCountry, type FieldKey, type VaultData } from "@applypilot/core";

/** What the in-page filler receives. Only values for keys it may fill; never passwords. */
export type FillValue =
  | { kind: "text"; value: string }
  | { kind: "date"; iso: string }
  | { kind: "country"; code: string; raw: string }
  | { kind: "gender"; value: string }
  | { kind: "salutation"; value: string };

export type FillData = Partial<Record<FieldKey, FillValue>>;

const text = (v: string | undefined): FillValue | undefined => (v && v.trim() ? { kind: "text", value: v.trim() } : undefined);
const country = (v: string | undefined): FillValue | undefined => {
  const code = resolveCountry(v);
  return code ? { kind: "country", code, raw: v ?? "" } : undefined;
};

export function buildFillData(d: VaultData): FillData {
  const p = d.profile.personal;
  const a = p.address;
  const streetAndNumber = [a.street, a.houseNumber].filter(Boolean).join(" ");
  const out: FillData = {
    firstNames: text(p.firstNames),
    lastName: text(p.lastName),
    birthName: text(p.birthName),
    academicTitle: text(p.academicTitle),
    dateOfBirth: p.dateOfBirth ? { kind: "date", iso: p.dateOfBirth } : undefined,
    placeOfBirth: text(p.placeOfBirth),
    countryOfBirth: country(p.countryOfBirth),
    nationality: country(p.nationality),
    secondNationality: country(p.secondNationality),
    gender: p.gender && p.gender !== "unspecified" ? { kind: "gender", value: p.gender } : undefined,
    salutation: p.salutation ? { kind: "salutation", value: p.salutation } : undefined,
    addressCountry: country(a.country),
    addressAddition: text(a.addressLine2),
    streetAndNumber: text(streetAndNumber),
    street: text(a.street),
    houseNumber: text(a.houseNumber),
    postalCode: text(a.postalCode),
    city: text(a.city),
    state: text(a.state),
    phone: text(p.phone),
    mobile: text(p.phone),
    email: text(p.email),
    emailRepeat: text(p.email),
  };
  // a second nationality equal to the first is a profile slip, never something to submit
  if (out.secondNationality && out.nationality && JSON.stringify(out.secondNationality) === JSON.stringify(out.nationality)) delete out.secondNationality;
  // drop empties so the filler can report "missing in profile" precisely
  for (const k of Object.keys(out) as FieldKey[]) if (!out[k]) delete out[k];
  return out;
}

/** Everything a page fill needs: profile values + answers learned from the user. */
export interface FillJob {
  values: FillData;
  learned: { norm: string; kind: "text" | "select"; value: string }[];
}

export function buildJob(d: VaultData): FillJob {
  return { values: buildFillData(d), learned: d.learned.map(({ norm, kind, value }) => ({ norm, kind, value })) };
}

/** Fields a registration usually requires; used to word the "missing in profile" list. */
export const FIELD_NAMES: Record<FieldKey, string> = {
  salutation: "Salutation",
  gender: "Gender",
  academicTitle: "Academic title",
  lastName: "Last name",
  firstNames: "First name(s)",
  birthName: "Birth name",
  dateOfBirth: "Date of birth",
  placeOfBirth: "Place of birth",
  countryOfBirth: "Country of birth",
  nationality: "Nationality",
  secondNationality: "Second nationality",
  addressCountry: "Country (address)",
  addressAddition: "Address addition",
  streetAndNumber: "Street and number",
  street: "Street",
  houseNumber: "House number",
  postalCode: "Postcode",
  city: "City",
  state: "State",
  phone: "Phone",
  mobile: "Mobile",
  email: "Email",
  emailRepeat: "Email (repeat)",
};
