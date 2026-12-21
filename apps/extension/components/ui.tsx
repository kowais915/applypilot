import { useEffect, useMemo, useState } from "react";
import { COUNTRY_CODES, countryLabel, resolveCountry } from "@applypilot/core";
import type { ButtonHTMLAttributes, ReactNode } from "react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function Button({
  variant = "primary",
  className,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" }) {
  return (
    <button
      {...p}
      className={cx(
        "inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-medium transition disabled:opacity-40",
        variant === "primary" && "bg-lock text-white hover:bg-black",
        variant === "ghost" && "border border-line bg-white hover:border-ink",
        variant === "danger" && "border border-red-300 bg-white text-red-700 hover:bg-red-50",
        className,
      )}
    />
  );
}

export function Card({ title, actions, children }: { title?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-white/70 p-3">
      {(title || actions) && (
        <div className="mb-2 flex items-center justify-between gap-2">
          {title && <h3 className="text-[13px] font-semibold text-ink">{title}</h3>}
          {actions}
        </div>
      )}
      <div className="space-y-2.5">{children}</div>
    </section>
  );
}

export function Field({ label, hint, children, warn }: { label: string; hint?: string; children: ReactNode; warn?: boolean }) {
  return (
    <label className="block">
      <span className="mb-1 flex items-center gap-1 text-[12px] font-medium text-muted">
        {label}
        {warn && <span title="Missing — will be flagged in the report">⚠️</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-muted">{hint}</span>}
    </label>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-2">{children}</div>;
}

/** Text input that stores undefined for empty (rule 6: empty ≠ invented). */
export function Text({
  value,
  onChange,
  placeholder,
  type = "text",
}: {
  value: string | undefined;
  onChange: (v: string | undefined) => void;
  placeholder?: string;
  type?: string;
}) {
  return (
    <input type={type} value={value ?? ""} placeholder={placeholder} onChange={(e) => onChange(e.target.value === "" ? undefined : e.target.value)} />
  );
}

export function Num({ value, onChange, step = "any", placeholder }: { value: number | undefined; onChange: (v: number | undefined) => void; step?: string; placeholder?: string }) {
  return (
    <input
      type="number"
      step={step}
      inputMode="decimal"
      placeholder={placeholder}
      value={value ?? ""}
      onChange={(e) => {
        const n = e.target.valueAsNumber;
        onChange(Number.isFinite(n) ? n : undefined);
      }}
    />
  );
}

export function Select<T extends string>({
  value,
  onChange,
  options,
  placeholder = "—",
}: {
  value: T | undefined;
  onChange: (v: T | undefined) => void;
  options: readonly (readonly [T, string])[];
  placeholder?: string;
}) {
  return (
    <select value={value ?? ""} onChange={(e) => onChange((e.target.value || undefined) as T | undefined)}>
      <option value="">{placeholder}</option>
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}

export function YesNo({ value, onChange }: { value: boolean | undefined; onChange: (v: boolean | undefined) => void }) {
  return (
    <Select
      value={value === undefined ? undefined : value ? "yes" : "no"}
      onChange={(v) => onChange(v === undefined ? undefined : v === "yes")}
      options={[
        ["yes", "Yes"],
        ["no", "No"],
      ]}
    />
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-md border border-dashed border-line p-3 text-center text-muted">{children}</p>;
}

/** Generic list editor for schools, degrees, tests, work. */
export function ListEditor<T extends { id: string }>({
  items,
  onChange,
  make,
  title,
  render,
  noun,
  openLast = true,
}: {
  items: T[];
  onChange: (items: T[]) => void;
  make: () => T;
  title: (item: T, i: number) => ReactNode;
  render: (item: T, set: (patch: Partial<T>) => void) => ReactNode;
  noun: string;
  /** open the newest item by default (off for long imported lists) */
  openLast?: boolean;
}) {
  return (
    <div className="space-y-3">
      {items.length === 0 && <Empty>No {noun} yet.</Empty>}
      {items.map((item, i) => (
        <details key={item.id} className="group rounded-lg border border-line bg-white" open={openLast && i === items.length - 1}>
          <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 font-medium">
            <span className="min-w-0 truncate">{title(item, i)}</span>
            <span className="text-muted group-open:rotate-90">›</span>
          </summary>
          <div className="space-y-2.5 border-t border-line p-3">
            {render(item, (patch) => onChange(items.map((x) => (x.id === item.id ? { ...x, ...patch } : x))))}
            <div className="flex justify-end">
              <Button variant="danger" onClick={() => onChange(items.filter((x) => x.id !== item.id))}>
                Remove
              </Button>
            </div>
          </div>
        </details>
      ))}
      <Button variant="ghost" className="w-full" onClick={() => onChange([...items, make()])}>
        + Add {noun}
      </Button>
    </div>
  );
}

/** Keeps local text; commits only when the pattern matches (or empty → undefined). */
export function ValidatedText({
  value,
  onChange,
  pattern,
  placeholder,
  type = "text",
}: {
  value: string | undefined;
  onChange: (v: string | undefined) => void;
  pattern: RegExp;
  placeholder?: string;
  type?: string;
}) {
  const [local, setLocal] = useState(value ?? "");
  useEffect(() => setLocal(value ?? ""), [value]);
  const bad = local !== "" && !pattern.test(local);
  return (
    <input
      type={type}
      value={local}
      placeholder={placeholder}
      className={bad ? "!border-red-400" : undefined}
      onChange={(e) => {
        const t = e.target.value;
        setLocal(t);
        if (t === "") onChange(undefined);
        else if (pattern.test(t)) onChange(t);
      }}
    />
  );
}

export const MONTH_YEAR = /^(0[1-9]|1[0-2])\/\d{4}$/;
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function MonthYearInput(p: { value: string | undefined; onChange: (v: string | undefined) => void; placeholder?: string }) {
  return <ValidatedText {...p} pattern={MONTH_YEAR} placeholder={p.placeholder ?? "MM/YYYY"} />;
}

/** <input type=date> always yields ISO YYYY-MM-DD. */
export function DateInput({ value, onChange }: { value: string | undefined; onChange: (v: string | undefined) => void }) {
  return <input type="date" value={value ?? ""} onChange={(e) => onChange(e.target.value || undefined)} />;
}

/** Stores an ISO 3166 code; accepts legacy free text ("Pakistani") and shows it resolved. */
export function CountrySelect({ value, onChange, placeholder = "Choose country" }: { value: string | undefined; onChange: (v: string | undefined) => void; placeholder?: string }) {
  const code = resolveCountry(value) ?? "";
  const opts = useMemo(
    () => COUNTRY_CODES.map((c) => [c, countryLabel(c)] as const).sort((a, b) => a[1].localeCompare(b[1])),
    [],
  );
  return (
    <select value={code} onChange={(e) => onChange(e.target.value || undefined)}>
      <option value="">{value && !code ? `${value} (pick from list)` : placeholder}</option>
      {opts.map(([c, l]) => (
        <option key={c} value={c}>
          {l}
        </option>
      ))}
    </select>
  );
}
