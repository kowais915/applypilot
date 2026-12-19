/**
 * Modified Bavarian formula: German = 1 + 3 * (Nmax - Nd) / (Nmax - Nmin)
 *   Nmax = best grade on the home scale, Nmin = worst passing grade, Nd = obtained grade.
 * Works for both "higher is better" (e.g. CGPA 4.0) and "lower is better" scales.
 * Result is clamped to [1.0, 4.0].
 */
export function germanGrade(nd: number, nmax: number, nmin: number): number {
  if (![nd, nmax, nmin].every(Number.isFinite)) throw new Error("Grades must be finite numbers");
  if (nmax === nmin) throw new Error("Scale max and min must differ");
  const raw = 1 + (3 * (nmax - nd)) / (nmax - nmin);
  return Math.min(4, Math.max(1, raw));
}

/** Truncate (not round) to `decimals`, as German grade conventions do. */
export function truncate(value: number, decimals = 1): number {
  const f = 10 ** decimals;
  // epsilon guards against 2.3 being stored as 2.2999999
  return Math.trunc(value * f + 1e-9) / f;
}

/** Display helper: "2.3" (1 decimal) or "2.345" for portals that show 3 decimals. */
export function formatGermanGrade(nd: number, nmax: number, nmin: number, decimals = 1): string {
  return truncate(germanGrade(nd, nmax, nmin), decimals).toFixed(decimals);
}
