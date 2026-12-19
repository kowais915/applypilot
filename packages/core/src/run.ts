/**
 * Run engine + report types (implemented in milestone 2; defined now so the
 * background worker, adapters and side panel agree on one contract).
 * RunState is persisted in chrome.storage.session.
 */

export type RunPhase =
  | "idle"
  | "preflight"
  | "detect_portal"
  | "register"
  | "wait_user" // login / password / captcha / verification / declaration — user acts, run resumes
  | "detect_step"
  | "fill_step"
  | "verify"
  | "advance"
  | "stopped_before_submit"
  | "report"
  | "error";

export type BlockerKind =
  | "login"
  | "password"
  | "captcha"
  | "email_verification"
  | "session_expired"
  | "site_error";

export interface RunState {
  runId: string;
  tabId: number;
  portal: string; // adapter id, e.g. "uni_assist", "hisinone", "generic"
  programmeIds: string[];
  currentProgrammeIndex: number;
  phase: RunPhase;
  step: { index: number; total?: number; name?: string };
  blocker?: { kind: BlockerKind; message: string; since: string };
  startedAt: string;
  updatedAt: string;
}

export type Confidence = "high" | "medium" | "low";

export interface FilledField {
  pageUrl: string;
  stepName?: string;
  selector: string; // stable selector for "Jump to field"
  label: string;
  value: string;
  profilePath?: string; // e.g. "degrees[0].grade"
  confidence: Confidence;
  verified: boolean; // re-read after fill matched
}

export interface AttachedFile {
  pageUrl: string;
  slotLabel: string;
  documentId: string;
  fileName: string;
  transformed?: "compressed" | "merged" | "rasterized";
}

export interface NeedsUser {
  kind: "password" | "declaration" | "submit" | "create_account" | "payment" | "verification" | "missing_data";
  label: string;
  pageUrl: string;
  selector?: string;
}

export interface Report {
  runId: string;
  programmeId: string;
  filled: FilledField[];
  attached: AttachedFile[];
  uncertain: FilledField[]; // ⚠️
  needsUser: NeedsUser[]; // 🔒
  screenshots: { pageUrl: string; stepName?: string; dataUrl: string }[];
  finishedAt: string;
}
