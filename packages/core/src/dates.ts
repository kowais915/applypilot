export interface MonthYearParts {
  month: number;
  year: number;
}
export interface DmyParts {
  day: number;
  month: number;
  year: number;
}

const MY = /^\s*(0?[1-9]|1[0-2])\s*[/.-]\s*(\d{4})\s*$/;

export function parseMonthYear(s: string): MonthYearParts | null {
  const m = MY.exec(s);
  if (!m) return null;
  return { month: Number(m[1]), year: Number(m[2]) };
}

export function formatMonthYear(p: MonthYearParts): string {
  return `${String(p.month).padStart(2, "0")}/${p.year}`;
}

/** Parses "MM/YYYY - MM/YYYY" (also en-dash, "bis", "to"). `to` null = ongoing. */
export function parsePeriod(s: string): { from: MonthYearParts; to: MonthYearParts | null } | null {
  const parts = s.split(/\s*(?:-|–|—|bis|to)\s*/i).filter(Boolean);
  if (parts.length < 1 || parts.length > 2) return null;
  const from = parseMonthYear(parts[0]!);
  if (!from) return null;
  if (parts.length === 1) return { from, to: null };
  const to = parseMonthYear(parts[1]!);
  if (!to) return null;
  if (to.year * 12 + to.month < from.year * 12 + from.month) return null;
  return { from, to };
}

/** uni-assist style: "09/2015 - 06/2019" */
export function formatPeriod(from: string | undefined, to: string | undefined): string {
  if (!from) return "";
  return to ? `${from} - ${to}` : `${from} -`;
}

/** ISO "YYYY-MM-DD" → parts for Day/Month/Year dropdowns. */
export function isoToDmy(iso: string): DmyParts | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const d = { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
  const date = new Date(Date.UTC(d.year, d.month - 1, d.day));
  if (date.getUTCMonth() !== d.month - 1 || date.getUTCDate() !== d.day) return null;
  return d;
}

/** Parses German/European "D.M.YYYY" or "D/M/YYYY" into ISO. */
export function dmyToIso(s: string): string | null {
  const m = /^\s*(\d{1,2})[./-](\d{1,2})[./-](\d{4})\s*$/.exec(s);
  if (!m) return null;
  const iso = `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  return isoToDmy(iso) ? iso : null;
}

/** "D.M.YYYY" (German display) */
export function isoToGerman(iso: string): string {
  const d = isoToDmy(iso);
  if (!d) return "";
  return `${String(d.day).padStart(2, "0")}.${String(d.month).padStart(2, "0")}.${d.year}`;
}
