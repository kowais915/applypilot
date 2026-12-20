import type { FieldKey } from "@applypilot/core";

export interface PageFillReport {
  url: string;
  title: string;
  at: string;
  filled: { label: string; key: FieldKey | "learned" | "password" | "ai" | "draft"; value: string }[];
  kept: { label: string; value: string }[];
  needsYou: { label: string; reason: "password" | "captcha" | "declaration" | "external_login" | "file" }[];
  missing: { label: string; key: FieldKey }[]; // field found on page, profile has no value
  unknown: { label: string; required: boolean }[]; // couldn't match
  failed: { label: string; key: FieldKey }[];
  auto?: boolean; // filled automatically on page load
  /** Empty fields ApplyPilot couldn't match: what the AI matcher and the drafter can work on. */
  open?: OpenField[];
}

export interface OpenField {
  label: string;
  norm: string;
  kind: "text" | "select" | "date" | "long";
  options?: string[];
  maxLength?: number;
  required: boolean;
}

/** Combine the first fill with a follow-up (AI match or draft) on the same page. */
export function mergeReports(prev: PageFillReport, next: PageFillReport): PageFillReport {
  const done = new Set(next.filled.map((f) => f.label));
  const keep = <T extends { label: string }>(a: T[]) => a.filter((x) => !done.has(x.label));
  return {
    ...prev,
    at: next.at,
    filled: [...prev.filled, ...next.filled.filter((f) => !prev.filled.some((p) => p.label === f.label))],
    missing: keep(prev.missing),
    unknown: keep(prev.unknown),
    open: keep(prev.open ?? []),
  };
}

export const REPORT_KEY = (tabId: number) => `report:${tabId}`;
