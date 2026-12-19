/**
 * Country resolution: free text ("Pakistani", "Pakistan", "Deutschland", "PK") → ISO 3166-1 alpha-2,
 * and ISO → every name a portal dropdown might use (EN + DE + aliases).
 */

const CODES =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW".split(
    " ",
  );

/** Demonyms + common aliases that Intl names don't cover. */
const ALIASES: Record<string, string[]> = {
  PK: ["pakistani", "pakistanisch", "islamic republic of pakistan"],
  IN: ["indian", "indisch", "bharat"],
  BD: ["bangladeshi", "bangladeschisch"],
  LK: ["sri lankan"],
  NP: ["nepali", "nepalese"],
  AF: ["afghan", "afghanisch"],
  IR: ["iranian", "iranisch", "iran islamic republic", "persia"],
  IQ: ["iraqi"],
  SY: ["syrian", "syrisch"],
  TR: ["turkish", "türkisch", "turkiye", "türkiye"],
  EG: ["egyptian", "ägyptisch"],
  NG: ["nigerian", "nigerianisch"],
  GH: ["ghanaian"],
  KE: ["kenyan"],
  ET: ["ethiopian"],
  MA: ["moroccan", "marokkanisch"],
  TN: ["tunisian"],
  DZ: ["algerian"],
  JO: ["jordanian"],
  LB: ["lebanese"],
  SA: ["saudi", "saudi arabian"],
  AE: ["emirati", "uae"],
  CN: ["chinese", "chinesisch", "prc", "people's republic of china"],
  TW: ["taiwanese"],
  HK: ["hong konger"],
  JP: ["japanese", "japanisch"],
  KR: ["korean", "south korean", "südkoreanisch", "republic of korea", "korea republic"],
  VN: ["vietnamese", "viet nam"],
  ID: ["indonesian"],
  MY: ["malaysian"],
  PH: ["filipino", "philippine"],
  TH: ["thai"],
  US: ["american", "usa", "u.s.a.", "united states of america", "amerikanisch"],
  GB: ["british", "uk", "u.k.", "united kingdom", "great britain", "britisch", "england"],
  CA: ["canadian", "kanadisch"],
  AU: ["australian"],
  DE: ["german", "deutsch", "deutschland", "brd", "federal republic of germany"],
  AT: ["austrian", "österreichisch"],
  CH: ["swiss", "schweizerisch"],
  FR: ["french", "französisch"],
  IT: ["italian", "italienisch"],
  ES: ["spanish", "spanisch"],
  PT: ["portuguese"],
  NL: ["dutch", "niederländisch", "holland"],
  PL: ["polish", "polnisch"],
  RU: ["russian", "russisch", "russian federation"],
  UA: ["ukrainian", "ukrainisch"],
  BR: ["brazilian", "brasilianisch"],
  MX: ["mexican", "mexikanisch"],
  CO: ["colombian"],
  AR: ["argentinian", "argentine"],
  CL: ["chilean"],
  PE: ["peruvian"],
  ZA: ["south african"],
  CM: ["cameroonian"],
  UZ: ["uzbek"],
  KZ: ["kazakh"],
  AZ: ["azerbaijani"],
  GE: ["georgian"],
  AM: ["armenian"],
};

export function normaliseName(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ß/g, "ss")
    .replace(/[().,']/g, " ")
    .replace(/\b(the|republic of|rep|isl|islamic|federal|democratic|people s)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

let cache: Map<string, string[]> | null = null;

/** ISO code → list of normalised names (EN, DE, aliases). */
export function countryNames(): Map<string, string[]> {
  if (cache) return cache;
  const m = new Map<string, string[]>();
  let en: Intl.DisplayNames | null = null;
  let de: Intl.DisplayNames | null = null;
  try {
    en = new Intl.DisplayNames(["en"], { type: "region" });
    de = new Intl.DisplayNames(["de"], { type: "region" });
  } catch {
    /* very old runtime: aliases only */
  }
  for (const c of CODES) {
    const names = new Set<string>();
    for (const n of [en?.of(c), de?.of(c), ...(ALIASES[c] ?? [])]) if (n && n !== c) names.add(normaliseName(n));
    m.set(c, [...names].filter(Boolean));
  }
  cache = m;
  return m;
}

/** Free text → ISO code, or null if unsure. */
export function resolveCountry(input: string | undefined): string | null {
  if (!input) return null;
  const raw = input.trim();
  if (/^[A-Za-z]{2}$/.test(raw) && countryNames().has(raw.toUpperCase())) return raw.toUpperCase();
  const n = normaliseName(raw);
  if (!n) return null;
  for (const [code, names] of countryNames()) if (names.includes(n)) return code;
  return null;
}

/**
 * Pick the dropdown option that names this country.
 * Handles "Pakistan, (Isl. Rep.)", "Iran, Islamic Republic of", "Korea (Republic of)", "Deutschland".
 */
export function matchCountryOption(code: string, options: string[]): number {
  const names = countryNames().get(code) ?? [];
  if (!names.length) return -1;
  const opts = options.map((o) => normaliseName(o));
  // exact normalised
  let i = opts.findIndex((o) => names.includes(o));
  if (i >= 0) return i;
  // first segment before comma/paren
  const heads = options.map((o) => normaliseName(o.split(/[,(]/)[0] ?? ""));
  i = heads.findIndex((h) => h && names.includes(h));
  if (i >= 0) return i;
  // option starts with a name (longest names first to avoid "Guinea" vs "Guinea-Bissau")
  const byLen = [...names].sort((a, b) => b.length - a.length);
  i = opts.findIndex((o) => byLen.some((n) => n.length >= 4 && (o === n || o.startsWith(n + " "))));
  return i;
}

export function countryLabel(code: string | undefined, locale = "en"): string {
  if (!code) return "";
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

export const COUNTRY_CODES = CODES;
