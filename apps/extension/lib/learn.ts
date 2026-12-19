import {
  GENDER_WORDS,
  normLabel,
  parseDateInput,
  resolveCountry,
  SALUTATION_WORDS,
  splitStreet,
  wordKey,
  type FieldKey,
  type LearnedAnswer,
  type VaultData,
} from "@applypilot/core";

/** Sent by the page when the user fills or corrects a field after a run. */
export interface LearnEvent {
  label: string;
  key?: FieldKey;
  kind: "text" | "select" | "date";
  value: string; // typed text, or the chosen option's text
  dateFormat?: "iso" | "mdy" | "dmy-dot" | "dmy-slash";
  host: string;
}

export type Undo = { type: "path"; path: string[]; prev: unknown }[] | { type: "answer"; id: string; prev?: LearnedAnswer };

export interface LearnResult {
  id: string;
  label: string;
  saved: string; // human-readable value
  where: "profile" | "answers";
  at: string;
  undo: Undo;
}

type Personal = VaultData["profile"]["personal"];
const P = (k: keyof Personal) => ["profile", "personal", k as string];
const A = (k: keyof Personal["address"]) => ["profile", "personal", "address", k as string];

function getPath(o: unknown, path: string[]): unknown {
  return path.reduce<unknown>((x, k) => (x && typeof x === "object" ? (x as Record<string, unknown>)[k] : undefined), o);
}
function setPath<T>(o: T, path: string[], v: unknown): T {
  if (!path.length) return v as T;
  const [h, ...rest] = path as [string, ...string[]];
  const cur = (o as Record<string, unknown>)?.[h];
  return { ...(o as object), [h]: setPath(cur ?? {}, rest, v) } as T;
}

/** Which profile paths a field key writes, and the value(s) to write. Null = not representable. */
function profileWrites(ev: LearnEvent): [string[], unknown][] | null {
  const v = ev.value.trim();
  if (!ev.key || !v) return null;
  const country = () => {
    const code = resolveCountry(v.split(/[,(]/)[0]) ?? resolveCountry(v);
    return code;
  };
  switch (ev.key) {
    case "firstNames":
    case "lastName":
    case "birthName":
    case "academicTitle":
    case "placeOfBirth":
    case "phone":
    case "email":
      return [[P(ev.key), v]];
    case "mobile":
      return [[P("phone"), v]];
    case "addressAddition":
      return [[A("addressLine2"), v]];
    case "street":
    case "houseNumber":
    case "postalCode":
    case "city":
    case "state":
      return [[A(ev.key === "postalCode" ? "postalCode" : ev.key), v]];
    case "streetAndNumber": {
      const s = splitStreet(v);
      return [
        [A("street"), s.street],
        [A("houseNumber"), s.houseNumber],
      ];
    }
    case "dateOfBirth": {
      const iso = parseDateInput(v, ev.dateFormat ?? "dmy-dot");
      return iso ? [[P("dateOfBirth"), iso]] : null;
    }
    case "countryOfBirth":
    case "nationality":
    case "secondNationality": {
      const c = country();
      return c ? [[P(ev.key), c]] : null;
    }
    case "addressCountry": {
      const c = country();
      return c ? [[A("country"), c]] : null;
    }
    case "gender": {
      const g = wordKey(GENDER_WORDS, v);
      return g ? [[P("gender"), g]] : null;
    }
    case "salutation": {
      const s = wordKey(SALUTATION_WORDS, v);
      return s ? [[P("salutation"), s]] : null;
    }
    default:
      return null; // emailRepeat etc.
  }
}

export function applyLearning(d: VaultData, ev: LearnEvent): { data: VaultData; result: LearnResult | null } {
  const at = new Date().toISOString();
  const id = crypto.randomUUID();
  const writes = profileWrites(ev);
  if (writes) {
    const changed = writes.filter(([path, v]) => getPath(d, path) !== v);
    if (!changed.length) return { data: d, result: null };
    let next = d;
    const undo: Undo = [];
    for (const [path, v] of changed) {
      undo.push({ type: "path", path, prev: getPath(d, path) });
      next = setPath(next, path, v);
    }
    return { data: next, result: { id, label: ev.label, saved: ev.value.trim(), where: "profile", at, undo } };
  }
  if (ev.key === "emailRepeat") return { data: d, result: null };

  // no profile field for it → learned answer, matched by label next time
  const norm = normLabel(ev.label);
  const value = ev.value.trim();
  if (!norm || !value) return { data: d, result: null };
  const prev = d.learned.find((a) => a.norm === norm);
  if (prev && prev.value === value) return { data: d, result: null };
  const ans: LearnedAnswer = {
    id: prev?.id ?? crypto.randomUUID(),
    label: ev.label.replace(/^\s*\*\s*/, ""),
    norm,
    kind: ev.kind === "select" ? "select" : "text",
    value,
    hosts: [...new Set([...(prev?.hosts ?? []), ev.host])],
    updatedAt: at,
  };
  return {
    data: { ...d, learned: prev ? d.learned.map((a) => (a.id === prev.id ? ans : a)) : [...d.learned, ans] },
    result: { id, label: ans.label, saved: value, where: "answers", at, undo: { type: "answer", id: ans.id, prev } },
  };
}

export function undoLearning(d: VaultData, r: LearnResult): VaultData {
  if (Array.isArray(r.undo)) return r.undo.reduce((acc, u) => setPath(acc, u.path, u.prev), d);
  const u = r.undo;
  return { ...d, learned: u.prev ? d.learned.map((a) => (a.id === u.id ? u.prev! : a)) : d.learned.filter((a) => a.id !== u.id) };
}

export const LEARNED_KEY = (tabId: number) => `learned:${tabId}`;
