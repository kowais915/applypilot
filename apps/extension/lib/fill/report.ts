import type { FieldKey } from "@applypilot/core";

export interface PageFillReport {
  url: string;
  title: string;
  at: string;
  filled: { label: string; key: FieldKey | "learned" | "password"; value: string }[];
  kept: { label: string; value: string }[];
  needsYou: { label: string; reason: "password" | "captcha" | "declaration" | "external_login" | "file" }[];
  missing: { label: string; key: FieldKey }[]; // field found on page, profile has no value
  unknown: { label: string; required: boolean }[]; // couldn't match
  failed: { label: string; key: FieldKey }[];
  auto?: boolean; // filled automatically on page load
}

export const REPORT_KEY = (tabId: number) => `report:${tabId}`;
