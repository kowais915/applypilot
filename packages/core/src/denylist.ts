/**
 * Hard rules 1, 2, 4: controls the extension must NEVER click / tick.
 * Matching is done on normalised visible text (+ aria-label / value / title).
 * Position-in-flow checks (last wizard step, payment route) live in the run engine;
 * this module is the text layer and is deliberately over-inclusive.
 */

export type ForbiddenKind = "submit" | "payment" | "create_account" | "declaration";

export function normalise(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "") // ä→a etc.
    .replace(/ß/g, "ss")
    .replace(/\s+/g, " ")
    .trim();
}

const SUBMIT: RegExp[] = [
  /\bsubmit\b/,
  /\bsend\b/,
  /\bfinali[sz]e\b/,
  /\bcomplete (the )?application\b/,
  /\bapply now\b/,
  /\babsenden\b/,
  /\babschicken\b/,
  /\beinreichen\b/,
  /\bverbindlich\b/,
  /\bbewerbung (abschicken|absenden|einreichen|abschliessen)\b/,
  /\bantrag (abschicken|absenden|einreichen|stellen)\b/,
  /\bubermitteln\b/,
  /\babschliessen\b/,
];

const PAYMENT: RegExp[] = [
  /\bpay\b/,
  /\bpayment\b/,
  /\bcheckout\b/,
  /\bbezahlen\b/,
  /\bzahlung\b/,
  /\bzahlungspflichtig\b/,
  /\bzur kasse\b/,
  /\bkostenpflichtig\b/,
  /choose payment option/,
];

const CREATE_ACCOUNT: RegExp[] = [
  /\bcreate (an |my )?account\b/,
  /\bsign up\b/,
  /\bregister\b/,
  /\bregistrieren\b/,
  /\bregistrierung abschliessen\b/,
  /\bkonto anlegen\b/,
  /\bkonto erstellen\b/,
  /\bbewerberkonto anlegen\b/,
  /\bbenutzerkonto anlegen\b/,
];

const DECLARATION: RegExp[] = [
  /\bi (hereby )?(confirm|declare|certify|assure|agree|accept|consent)\b/,
  /\bi have read\b/,
  /\bterms (and|&) conditions\b/,
  /\bterms of (use|service)\b/,
  /\bprivacy\b/,
  /\bdata protection\b/,
  /\bconsent\b/,
  /\bich (versichere|bestatige|erklare|stimme|willige|akzeptiere|habe .* gelesen)\b/,
  /\bdatenschutz/,
  /\beinwilligung\b/,
  /\bnutzungsbedingungen\b/,
  /\bagb\b/,
  /\beidesstattlich/,
  /\bwahrheitsgemass\b/,
];

/** Benign texts that contain trigger words but are safe navigation. */
const ALLOW: RegExp[] = [
  /^(save|speichern)( (and|und) (continue|next|weiter))?$/,
  /^(next|weiter|continue|fortfahren)$/,
  /\bsend (verification|activation) (email|code|link) again\b/,
];

export function classifyControl(text: string): ForbiddenKind | null {
  const t = normalise(text);
  if (!t) return null;
  if (ALLOW.some((r) => r.test(t))) return null;
  if (PAYMENT.some((r) => r.test(t))) return "payment";
  if (CREATE_ACCOUNT.some((r) => r.test(t))) return "create_account";
  if (SUBMIT.some((r) => r.test(t))) return "submit";
  return null;
}

/** For checkboxes/radios: label text of a legal declaration / consent. */
export function isDeclaration(labelText: string): boolean {
  const t = normalise(labelText);
  return DECLARATION.some((r) => r.test(t));
}

export function isForbiddenClick(text: string): boolean {
  return classifyControl(text) !== null;
}
