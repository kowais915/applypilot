/**
 * Strong passwords for portal sign-ups. Generated in the extension, stored only in the encrypted vault,
 * and offered to Chrome's password manager (which syncs to the user's Google account) on submit.
 */

export interface PasswordRules {
  minLength: number;
  maxLength: number;
  specials: string; // allowed special characters
}

const DEFAULT: PasswordRules = { minLength: 16, maxLength: 20, specials: "!#%+-=?@" };

/** Read limits from the portal's hint text, e.g. "at least 8 characters … max. 20". */
export function rulesFromText(text: string): PasswordRules {
  const t = text.toLowerCase();
  const min = /(?:at least|mindestens|min\.?|minimum(?: of)?)\s*(\d{1,2})\s*(?:characters|chars|zeichen)/.exec(t);
  const max = /(?:at most|maximal|höchstens|max\.?|maximum(?: of)?)\s*(\d{1,3})\s*(?:characters|chars|zeichen)/.exec(t);
  const r = { ...DEFAULT };
  if (min) r.minLength = Math.max(r.minLength, Number(min[1]));
  if (max) r.maxLength = Math.min(Math.max(Number(max[1]), 8), 64);
  if (r.minLength > r.maxLength) r.minLength = r.maxLength;
  return r;
}

function pick(set: string, n: number): string {
  const out: string[] = [];
  const buf = new Uint32Array(n);
  crypto.getRandomValues(buf);
  for (const x of buf) out.push(set[x % set.length]!);
  return out.join("");
}

/** Always contains upper, lower, digit and special; no look-alikes (0/O, 1/l/I). */
export function generatePassword(rules: PasswordRules = DEFAULT): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digit = "23456789";
  const special = rules.specials || "!#%+-=?@";
  const len = Math.min(Math.max(rules.minLength, 12), rules.maxLength);
  const required = [pick(upper, 1), pick(lower, 1), pick(digit, 1), pick(special, 1)];
  const rest = pick(upper + lower + digit + special, len - required.length).split("");
  const all = [...required, ...rest];
  // Fisher–Yates with crypto randomness
  const r = new Uint32Array(all.length);
  crypto.getRandomValues(r);
  for (let i = all.length - 1; i > 0; i--) {
    const j = r[i]! % (i + 1);
    [all[i], all[j]] = [all[j]!, all[i]!];
  }
  return all.join("");
}

export function meetsBasicPolicy(p: string): boolean {
  return p.length >= 8 && /[A-Z]/.test(p) && /[a-z]/.test(p) && /\d/.test(p) && /[^A-Za-z0-9_\s]/.test(p);
}
