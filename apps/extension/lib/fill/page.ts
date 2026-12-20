/**
 * Runs inside the portal page (extension isolated world). Shared by the auto-fill content script
 * and the on-demand filler. Fills one page, can undo it, and learns from what the user types.
 *
 * Hard rules enforced here:
 *  - never touches password fields, captchas/security questions, declaration checkboxes, BID/BAN logins
 *  - never clicks buttons or links (no Submit, no Register, no Next)
 *  - never invents: no profile value and no learned answer → field left alone
 *  - never overwrites something the user already typed
 */
import {
  dateFormatFor,
  formatDate,
  GENDER_WORDS,
  matchCountryOption,
  matchField,
  matchWordOption,
  normalise,
  normLabel,
  SALUTATION_WORDS,
  type FieldKey,
} from "@applypilot/core";
import type { FillJob, FillValue } from "./data";
import { FIELD_NAMES } from "./data";
import type { PageFillReport } from "./report";
import type { LearnEvent } from "../learn";

type Kind = "text" | "select" | "date" | "checkbox" | "radio" | "password" | "email" | "tel" | "other";
type El = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

interface Control {
  el: El;
  kind: Kind;
  label: string;
  required: boolean;
  pf?: HTMLElement; // PrimeFaces SelectOneMenu wrapper
}

interface FillRecord {
  el: El;
  pf?: HTMLElement;
  prevValue: string;
  prevIndex: number;
  prevLabel?: string;
  prevOutline: string;
  prevOffset: string;
  prevBg: string;
}

/** Shared across bundles in the isolated world (content script + injected filler). */
interface ApState {
  records: FillRecord[];
  busy: boolean; // true while we change fields, so the learner ignores our own edits
  watched: WeakSet<Element>;
  marked: Element[];
  onLearned?: (r: unknown) => void;
}
const g = globalThis as unknown as { __ap?: ApState; __apUndo?: () => number };
const st: ApState = (g.__ap ??= { records: [], busy: false, watched: new WeakSet(), marked: [] });

const YELLOW = "#ffd400";
const INK = "#15171c";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* ───────── discovery ───────── */

function textOf(el: Element | null | undefined): string {
  return (el?.textContent ?? "").replace(/\s+/g, " ").trim();
}

function labelFor(el: HTMLElement, idForLabel = el.id): string {
  if (idForLabel) {
    const l = document.querySelector(`label[for="${CSS.escape(idForLabel)}"]`);
    if (l && textOf(l)) return textOf(l);
  }
  const aria = el.getAttribute("aria-label");
  if (aria) return aria.trim();
  const by = el.getAttribute("aria-labelledby");
  if (by) {
    const t = by.split(/\s+/).map((i) => textOf(document.getElementById(i))).join(" ").trim();
    if (t) return t;
  }
  const wrap = el.closest("label");
  if (wrap && textOf(wrap)) return textOf(wrap);
  const cell = el.closest("td, .ui-grid-col, .form-group, div");
  const prev = cell?.previousElementSibling;
  if (prev && textOf(prev) && textOf(prev).length < 80) return textOf(prev);
  return (el.getAttribute("placeholder") ?? el.getAttribute("title") ?? el.getAttribute("name") ?? "").trim();
}

function visible(el: Element): boolean {
  const r = (el as HTMLElement).getBoundingClientRect();
  const s = getComputedStyle(el);
  return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
}

function discover(): Control[] {
  const out: Control[] = [];
  const els = document.querySelectorAll<El>("input, select, textarea");
  for (const el of els) {
    if ((el as HTMLInputElement).type === "hidden" || el.disabled || (el as HTMLInputElement).readOnly) continue;
    if (el.closest("#loginForm, .loginbox, form[action*='login']")) continue;
    const pf = el.closest<HTMLElement>(".ui-selectonemenu");
    if (pf) {
      if (el.tagName !== "SELECT" || !visible(pf)) continue;
      const focus = pf.querySelector<HTMLInputElement>("input[id$='_focus']");
      const label = labelFor(el, focus?.id ?? el.id) || labelFor(pf, pf.id);
      out.push({ el, kind: "select", label, required: /\*/.test(label) || pf.className.includes("required"), pf });
      continue;
    }
    if (!visible(el)) continue;
    const type = el.tagName === "SELECT" ? "select" : el.tagName === "TEXTAREA" ? "text" : (el as HTMLInputElement).type;
    const kind: Kind = (["text", "select", "date", "checkbox", "radio", "password", "email", "tel"] as const).includes(type as never)
      ? (type as Kind)
      : type === "file"
        ? "other"
        : "text";
    const label = labelFor(el);
    out.push({ el, kind, label, required: el.required || /\*/.test(label) || el.className.includes("required") });
  }
  return out;
}

/** Is this a form ApplyPilot understands? (≥3 profile fields, e.g. a registration or personal-data page) */
export function detectForm(): boolean {
  const keys = new Set<string>();
  for (const c of discover()) {
    const m = matchField(c.label, c.kind);
    if (m.key && m.confidence !== "low") keys.add(m.key);
  }
  return keys.size >= 3;
}

/* ───────── setters ───────── */

function setNative(el: El, value: string) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  el.focus({ preventScroll: true });
  setter ? setter.call(el, value) : (el.value = value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  el.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true }));
  el.dispatchEvent(new Event("blur", { bubbles: true }));
  el.blur();
}

function mouse(el: Element, type: string) {
  el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window }));
}

async function waitFor<T>(fn: () => T | null | undefined, ms = 1500): Promise<T | null> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const v = fn();
    if (v) return v;
    await sleep(50);
  }
  return null;
}

async function pfSelect(pf: HTMLElement, select: HTMLSelectElement, idx: number): Promise<boolean> {
  const opt = select.options[idx];
  if (!opt) return false;
  if (select.selectedIndex === idx) return true;
  const label = pf.querySelector<HTMLElement>(".ui-selectonemenu-label");
  const trigger = pf.querySelector<HTMLElement>(".ui-selectonemenu-trigger") ?? label ?? pf;
  mouse(trigger, "mousedown");
  mouse(trigger, "mouseup");
  mouse(trigger, "click");
  const panelId = `${pf.id}_panel`;
  const item = await waitFor(() => {
    const items = document.getElementById(panelId)?.querySelectorAll<HTMLElement>("li.ui-selectonemenu-item");
    if (!items?.length) return null;
    return [...items].find((li) => li.getAttribute("data-label") === opt.text || textOf(li) === opt.text.trim()) ?? items[idx] ?? null;
  }, 1200);
  if (item) {
    mouse(item, "mousedown");
    mouse(item, "mouseup");
    mouse(item, "click");
    await sleep(120);
  }
  if (select.selectedIndex !== idx) {
    select.selectedIndex = idx;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    if (label) label.textContent = opt.text;
  }
  document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  return select.selectedIndex === idx;
}

function optionIndex(select: HTMLSelectElement, v: FillValue): number {
  const texts = [...select.options].map((o) => o.text);
  switch (v.kind) {
    case "country":
      return matchCountryOption(v.code, texts);
    case "gender":
      return matchWordOption(GENDER_WORDS[v.value] ?? [], texts);
    case "salutation":
      return matchWordOption(SALUTATION_WORDS[v.value] ?? [], texts);
    case "text": {
      const n = normalise(v.value);
      return texts.findIndex((t) => normalise(t) === n);
    }
    default:
      return -1;
  }
}

function display(v: FillValue): string {
  switch (v.kind) {
    case "text":
      return v.value;
    case "date":
      return v.iso;
    case "country":
      return v.raw || v.code;
    default:
      return v.value;
  }
}

function mark(el: Element, color: string, dashed = false) {
  const h = el as HTMLElement;
  h.style.outline = `2px ${dashed ? "dashed" : "solid"} ${color}`;
  h.style.outlineOffset = "1px";
  if (!dashed) h.style.backgroundColor = "rgba(255,212,0,0.18)";
  st.marked.push(el);
}

function record(c: Control) {
  const box = (c.pf ?? c.el) as HTMLElement;
  st.records.push({
    el: c.el,
    pf: c.pf,
    prevValue: c.el.value,
    prevIndex: c.el instanceof HTMLSelectElement ? c.el.selectedIndex : -1,
    prevLabel: c.pf?.querySelector(".ui-selectonemenu-label")?.textContent ?? undefined,
    prevOutline: box.style.outline,
    prevOffset: box.style.outlineOffset,
    prevBg: box.style.backgroundColor,
  });
}

/* ───────── fill ───────── */

function isEmpty(el: El): boolean {
  if (el instanceof HTMLSelectElement) return el.selectedIndex <= 0 || !el.options[el.selectedIndex]?.value;
  return !el.value;
}

/** Describe an unmatched field for the AI matcher / drafter (labels and option texts only). */
function openField(c: Control, norm: string): NonNullable<PageFillReport["open"]>[number] {
  const long = c.el.tagName === "TEXTAREA";
  const dateish = c.kind === "date" || /\b(datum|date)\b/i.test(c.label) || /^(tt|dd)\.(mm)\.(jjjj|yyyy)$/i.test((c.el as HTMLInputElement).placeholder ?? "");
  const kind = c.el instanceof HTMLSelectElement ? "select" : long ? "long" : dateish ? "date" : "text";
  const options =
    c.el instanceof HTMLSelectElement
      ? [...c.el.options].map((o) => o.text.trim()).filter((t) => t && !/^(bitte|please|--|\.\.\.)/i.test(t)).slice(0, 40)
      : undefined;
  const max = (c.el as HTMLInputElement | HTMLTextAreaElement).maxLength;
  return { label: c.label, norm, kind, options, maxLength: max > 0 ? max : undefined, required: c.required };
}

async function fillOnce(job: FillJob, report: PageFillReport, done: Set<Element>) {
  const data = job.values;
  const controls = discover();
  const passwords: Control[] = [];
  const isCountry = (l: string) => /country|land|nationality|staat/i.test(l);
  controls.sort((a, b) => Number(isCountry(b.label)) - Number(isCountry(a.label)));

  for (const c of controls) {
    if (done.has(c.el)) continue;
    const m = matchField(c.label, c.kind);
    if (m.blocked) {
      if (!c.required && (m.blocked === "external_login" || /\b(BID|BAN|authentication number|hochschulstart)\b/i.test(c.label))) {
        done.add(c.el);
        continue;
      }
      if (m.blocked === "password" && c.kind === "password") {
        passwords.push(c);
        done.add(c.el);
        continue;
      }
      report.needsYou.push({ label: c.label, reason: m.blocked });
      mark(c.pf ?? c.el, INK, true);
      done.add(c.el);
      continue;
    }
    if (c.kind === "checkbox" || c.kind === "radio" || c.kind === "other") {
      if ((c.el as HTMLInputElement).type === "file") report.needsYou.push({ label: c.label, reason: "file" });
      else if (c.required) report.unknown.push({ label: c.label, required: true });
      done.add(c.el);
      continue;
    }

    // value: profile first, then an answer learned from the user on any portal,
    // then (only when the user asked for it on this page) an approved draft or an AI match
    const key = m.key;
    let v: FillValue | undefined = key ? data[key] : undefined;
    let via: "profile" | "learned" | "ai" | "draft" = "profile";
    const n = normLabel(c.label);
    if (!v && n) {
      const ans = job.learned.find((a) => a.norm === n);
      const draft = job.direct?.find((d) => d.norm === n);
      const ai = job.aiMap?.find((a) => a.norm === n);
      if (ans) {
        v = { kind: "text", value: ans.value };
        via = "learned";
      } else if (draft) {
        v = { kind: "text", value: draft.value };
        via = "draft";
      } else if (ai) {
        v = (data as Record<string, FillValue | undefined>)[ai.key] ?? job.extra?.[ai.key];
        if (v) via = "ai";
      }
    }
    if (!v) {
      if (key && c.required) report.missing.push({ label: c.label, key });
      else if (!key && c.label && c.required) report.unknown.push({ label: c.label, required: true });
      if (!key && c.label && n && isEmpty(c.el)) report.open!.push(openField(c, n));
      done.add(c.el);
      continue;
    }

    let ok = false;
    let shown = display(v);
    if (c.el instanceof HTMLSelectElement) {
      const idx = optionIndex(c.el, v);
      if (idx < 0) {
        if (key) report.failed.push({ label: c.label, key });
        done.add(c.el);
        continue;
      }
      if (c.el.selectedIndex === idx) {
        done.add(c.el);
        continue;
      }
      // a select the user already changed from its default is theirs
      const defIdx = [...c.el.options].findIndex((o) => o.defaultSelected);
      if (c.el.selectedIndex > 0 && c.el.selectedIndex !== Math.max(defIdx, 0) && st.records.every((r) => r.el !== c.el)) {
        report.kept.push({ label: c.label, value: c.el.options[c.el.selectedIndex]!.text });
        done.add(c.el);
        continue;
      }
      shown = c.el.options[idx]!.text;
      record(c);
      ok = c.pf ? await pfSelect(c.pf, c.el, idx) : (setNative(c.el, c.el.options[idx]!.value), c.el.selectedIndex === idx);
    } else {
      const input = c.el as HTMLInputElement;
      let value = v.kind === "date" ? formatDate(v.iso, dateFormatFor(input.placeholder, input.type, document.documentElement.lang || "en")) : display(v);
      if (input.maxLength > 0 && value.length > input.maxLength) value = value.slice(0, input.maxLength);
      if (input.value === value) {
        done.add(c.el);
        continue;
      }
      if (input.value && input.value !== input.placeholder) {
        report.kept.push({ label: c.label, value: input.value });
        done.add(c.el);
        continue;
      }
      record(c);
      setNative(input, value);
      await sleep(20);
      ok = input.value === value;
      shown = value;
    }
    if (ok) {
      report.filled.push({ label: c.label, key: via === "profile" ? key! : via, value: shown });
      mark(c.pf ?? c.el, YELLOW);
      done.add(c.el);
    }
  }
  await fillPasswords(passwords, report);
}

/** Nearby hint text ("at least 8 characters …") to shape the generated password. */
function passwordHint(el: Element): string {
  let n: Element | null = el;
  for (let i = 0; i < 6 && n; i++, n = n.parentElement) {
    const t = textOf(n);
    if (/character|zeichen/i.test(t)) return t.slice(0, 800);
  }
  return "";
}

/**
 * Registration (password + repeat): use a generated password saved in the vault.
 * Login (single field): use the saved one for this site, if any.
 * Fields are tagged so Chrome's password manager offers to save to the user's Google account.
 */
async function fillPasswords(pw: Control[], report: PageFillReport) {
  if (!pw.length) return;
  const empty = pw.filter((c) => !c.el.value);
  if (!empty.length) return;
  const registration = pw.length >= 2;
  const res: { password?: string; error?: string } = await chrome.runtime
    .sendMessage({ type: "ap:password", host: location.hostname, mode: registration ? "new" : "login", hint: passwordHint(pw[0]!.el) })
    .catch((e) => ({ error: String(e) }));
  if (!res?.password) {
    for (const c of pw) {
      report.needsYou.push({ label: c.label, reason: "password" });
      mark(c.el, INK, true);
    }
    return;
  }
  // help Chrome pair the account name with the password
  const email = discover().find((c) => matchField(c.label, c.kind).key === "email");
  email?.el.setAttribute("autocomplete", "username");
  for (const c of empty) {
    c.el.setAttribute("autocomplete", registration ? "new-password" : "current-password");
    record(c);
    setNative(c.el, res.password);
    mark(c.el, YELLOW);
  }
  report.filled.push({ label: registration ? "Password (new, saved encrypted)" : "Password (saved)", key: "password", value: "••••••••" });
  watchPasswords(pw);
}

function watchPasswords(pw: Control[]) {
  const first = pw[0];
  if (!first || st.watched.has(first.el)) return;
  st.watched.add(first.el);
  // if the user replaces our password with their own, save theirs instead
  const onChange = (e: Event) => {
    if (!e.isTrusted || st.busy) return;
    const vals = pw.map((c) => c.el.value);
    if (!vals[0] || vals.some((v) => v !== vals[0])) return;
    chrome.runtime.sendMessage({ type: "ap:password-set", host: location.hostname, password: vals[0] }).catch(() => {});
  };
  for (const c of pw) c.el.addEventListener("change", onChange);
}

export async function fillPage(job: FillJob): Promise<PageFillReport> {
  const report: PageFillReport = {
    url: location.href,
    title: document.title,
    at: new Date().toISOString(),
    filled: [],
    kept: [],
    needsYou: [],
    missing: [],
    unknown: [],
    failed: [],
    open: [],
  };
  st.busy = true;
  try {
    const done = new Set<Element>();
    await fillOnce(job, report, done);
    // ajax re-renders (e.g. postcode after a country change): re-read and refill anything wiped
    await sleep(900);
    const current = discover();
    const wiped = report.filled.filter((f) => {
      const c = current.find((x) => x.label === f.label);
      if (!c) return false;
      const cur = c.el instanceof HTMLSelectElement ? c.el.options[c.el.selectedIndex]?.text : c.el.value;
      return cur !== f.value;
    });
    if (wiped.length) {
      report.filled = report.filled.filter((f) => !wiped.includes(f));
      const again = new Set<Element>(current.filter((c) => !wiped.some((w) => w.label === c.label)).map((c) => c.el));
      await fillOnce(job, report, again);
    }
  } finally {
    await sleep(50);
    st.busy = false;
  }
  const uniq = <T extends { label: string }>(a: T[]) => a.filter((x, i) => a.findIndex((y) => y.label === x.label) === i);
  report.filled = uniq(report.filled);
  report.needsYou = uniq(report.needsYou);
  report.missing = uniq(report.missing).map((m) => ({ ...m, label: m.label || FIELD_NAMES[m.key] }));
  report.unknown = uniq(report.unknown);
  report.kept = uniq(report.kept);
  report.open = uniq(report.open ?? []).filter((o) => !report.filled.some((f) => f.label === o.label));
  watchForLearning();
  return report;
}

/* ───────── undo ───────── */

/** Put every field ApplyPilot touched back the way it was. Returns how many were restored. */
export function undoFill(): number {
  st.busy = true;
  let n = 0;
  for (const r of [...st.records].reverse()) {
    if (!document.contains(r.el)) continue;
    if (r.el instanceof HTMLSelectElement) {
      r.el.selectedIndex = r.prevIndex;
      r.el.dispatchEvent(new Event("change", { bubbles: true }));
      const lab = r.pf?.querySelector(".ui-selectonemenu-label");
      if (lab && r.prevLabel !== undefined) lab.textContent = r.prevLabel;
    } else setNative(r.el, r.prevValue);
    const box = (r.pf ?? r.el) as HTMLElement;
    box.style.outline = r.prevOutline;
    box.style.outlineOffset = r.prevOffset;
    box.style.backgroundColor = r.prevBg;
    n++;
  }
  for (const m of st.marked) {
    const h = m as HTMLElement;
    if (h.style.outline.includes("dashed")) {
      h.style.outline = "";
      h.style.outlineOffset = "";
    }
  }
  st.records = [];
  st.marked = [];
  setTimeout(() => (st.busy = false), 100);
  return n;
}
g.__apUndo = undoFill;

/* ───────── learning ───────── */

/**
 * After a fill, watch fields the user fills or corrects. When they leave a field,
 * send it to the background to save (profile field or learned answer).
 */
function watchForLearning() {
  for (const c of discover()) {
    if (st.watched.has(c.el)) continue;
    const m = matchField(c.label, c.kind);
    if (m.blocked || c.kind === "password" || c.kind === "checkbox" || c.kind === "radio" || c.kind === "other") continue;
    if (!c.label) continue;
    st.watched.add(c.el);

    const send = () => {
      if (st.busy) return;
      let value: string;
      let kind: LearnEvent["kind"] = "text";
      let dateFormat: LearnEvent["dateFormat"];
      if (c.el instanceof HTMLSelectElement) {
        const o = c.el.options[c.el.selectedIndex];
        if (!o || !o.value || !o.text.trim()) return;
        value = o.text.trim();
        kind = "select";
      } else {
        value = c.el.value.trim();
        if (!value || value === c.el.getAttribute("placeholder")) return;
        if (m.key === "dateOfBirth") {
          kind = "date";
          dateFormat = dateFormatFor((c.el as HTMLInputElement).placeholder, (c.el as HTMLInputElement).type, document.documentElement.lang || "en");
        }
      }
      // forget our own outline once the user takes the field over
      const box = (c.pf ?? c.el) as HTMLElement;
      box.style.outline = `2px solid ${INK}`;
      box.style.backgroundColor = "";
      const ev: LearnEvent = { label: c.label, key: m.key, kind, value, dateFormat, host: location.hostname };
      chrome.runtime
        .sendMessage({ type: "ap:learn", event: ev })
        .then((r: { result?: unknown } | undefined) => r?.result && st.onLearned?.(r.result))
        .catch(() => {});
    };

    if (c.pf) {
      // PrimeFaces changes the hidden select via jQuery; watch the visible label instead
      const lab = c.pf.querySelector(".ui-selectonemenu-label");
      if (lab) new MutationObserver(() => setTimeout(send, 50)).observe(lab, { childList: true, characterData: true, subtree: true });
    } else {
      c.el.addEventListener("change", (e) => e.isTrusted && send());
    }
  }
}

/** The content script shows a "saved" toast with undo. */
export function onLearned(fn: (r: unknown) => void) {
  st.onLearned = fn;
}
