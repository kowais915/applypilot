import { useState } from "react";
import { ApplicationStatus, type Account, type Application, type Programme } from "@applypilot/core";
import { useData } from "@/lib/store";
import { uid } from "@/lib/files";
import { Card, cx, DateInput, Field, ListEditor, Num, Row, Select, Text } from "./ui";

const TABS = [
  ["programmes", "Programmes"],
  ["applications", "Applications"],
  ["accounts", "Accounts"],
] as const;

const STATUS_OPTIONS = ApplicationStatus.options.map((s) => [s, s.replace(/_/g, " ")] as const);

function PasswordCell({ value, onChange }: { value?: string; onChange: (v: string | undefined) => void }) {
  const [show, setShow] = useState(false);
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex gap-1.5">
      <input type={show ? "text" : "password"} autoComplete="off" value={value ?? ""} onChange={(e) => onChange(e.target.value || undefined)} />
      <button type="button" className="rounded-md border border-line bg-white px-2 text-[12px]" onClick={() => setShow((s) => !s)}>
        {show ? "Hide" : "Show"}
      </button>
      <button
        type="button"
        className="rounded-md border border-line bg-white px-2 text-[12px]"
        disabled={!value}
        onClick={async () => {
          await navigator.clipboard.writeText(value ?? "");
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

export function Tracker() {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("programmes");
  const [data, update] = useData();

  const upcoming = [...data.programmes]
    .filter((p) => p.deadline && p.deadline >= new Date().toISOString().slice(0, 10))
    .sort((a, b) => a.deadline!.localeCompare(b.deadline!))
    .slice(0, 3);

  return (
    <div className="space-y-3">
      {upcoming.length > 0 && (
        <Card title="Next deadlines">
          {upcoming.map((p) => {
            const days = Math.ceil((Date.parse(p.deadline!) - Date.now()) / 86_400_000);
            return (
              <div key={p.id} className="flex justify-between gap-2">
                <span className="truncate">{p.university} — {p.name}</span>
                <span className={cx("shrink-0 font-mono", days <= 7 && "font-semibold text-warn")}>{days}d</span>
              </div>
            );
          })}
        </Card>
      )}

      <nav className="flex gap-1 rounded-lg border border-line bg-white p-1">
        {TABS.map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} className={cx("flex-1 rounded-md px-2 py-1 text-[12px] font-medium", tab === id ? "bg-ink text-paper" : "text-muted hover:text-ink")}>
            {label}
          </button>
        ))}
      </nav>

      {tab === "programmes" && (
        <ListEditor<Programme>
          noun="programme"
          items={data.programmes}
          onChange={(programmes) => update((d) => ({ ...d, programmes }))}
          make={() => ({ id: uid(), university: "", name: "", requiredDocuments: [] })}
          title={(p, i) => (p.university || p.name ? `${p.university} — ${p.name}` : `Programme ${i + 1}`)}
          render={(p, set) => (
            <>
              <Field label="University">
                <input value={p.university} onChange={(e) => set({ university: e.target.value })} />
              </Field>
              <Field label="Programme">
                <input value={p.name} onChange={(e) => set({ name: e.target.value })} placeholder="M.Sc. Artificial Intelligence" />
              </Field>
              <Row>
                <Field label="Semester">
                  <Text value={p.semester} onChange={(semester) => set({ semester })} placeholder="WiSe 2027/28" />
                </Field>
                <Field label="Portal">
                  <Select value={p.portal} onChange={(portal) => set({ portal })} options={[["uni_assist", "uni-assist"], ["hisinone", "HISinOne"], ["campusonline", "CAMPUSonline"], ["other", "Other"]]} />
                </Field>
              </Row>
              <Row>
                <Field label="Opens">
                  <DateInput value={p.opensAt} onChange={(opensAt) => set({ opensAt })} />
                </Field>
                <Field label="Deadline">
                  <DateInput value={p.deadline} onChange={(deadline) => set({ deadline })} />
                </Field>
              </Row>
              <Field label="Portal URL">
                <Text type="url" value={p.portalUrl} onChange={(portalUrl) => set({ portalUrl })} />
              </Field>
            </>
          )}
        />
      )}

      {tab === "applications" && (
        <ListEditor<Application>
          noun="application"
          items={data.applications}
          onChange={(applications) => update((d) => ({ ...d, applications }))}
          make={() => ({ id: uid(), programmeId: data.programmes[0]?.id ?? "", status: "planned" })}
          title={(a) => {
            const p = data.programmes.find((x) => x.id === a.programmeId);
            return `${p ? `${p.university} — ${p.name}` : "Unassigned"} · ${a.status.replace(/_/g, " ")}`;
          }}
          render={(a, set) => (
            <>
              <Field label="Programme">
                <Select value={a.programmeId || undefined} onChange={(programmeId) => set({ programmeId: programmeId ?? "" })} options={data.programmes.map((p) => [p.id, `${p.university} — ${p.name}`] as const)} />
              </Field>
              <Row>
                <Field label="Status">
                  <Select value={a.status} onChange={(status) => set({ status: status ?? "planned" })} options={STATUS_OPTIONS} />
                </Field>
                <Field label="Fee (€)">
                  <Num value={a.feeEur} onChange={(feeEur) => set({ feeEur })} />
                </Field>
              </Row>
              <Row>
                <Field label="Submitted">
                  <DateInput value={a.submittedAt} onChange={(submittedAt) => set({ submittedAt })} />
                </Field>
                <Field label="Application no.">
                  <Text value={a.applicationNumber} onChange={(applicationNumber) => set({ applicationNumber })} />
                </Field>
              </Row>
              <Field label="Notes">
                <textarea rows={2} value={a.notes ?? ""} onChange={(e) => set({ notes: e.target.value || undefined })} />
              </Field>
            </>
          )}
        />
      )}

      {tab === "accounts" && (
        <>
          <p className="rounded-md bg-line/60 px-3 py-2 text-[12px]">
            🔒 Passwords ApplyPilot creates are stored encrypted here, and Chrome offers to save them to your Google account when you register.
          </p>
          <ListEditor<Account>
            noun="account"
            items={data.accounts}
            onChange={(accounts) => update((d) => ({ ...d, accounts }))}
            make={() => ({ id: uid(), portal: "" })}
            title={(a, i) => a.portal || `Account ${i + 1}`}
            render={(a, set) => (
              <>
                <Field label="Portal host" hint="Checked before registering, to avoid duplicate accounts (important on uni-assist).">
                  <input value={a.portal} onChange={(e) => set({ portal: e.target.value })} placeholder="my.uni-assist.de" />
                </Field>
                <Row>
                  <Field label="Username / email">
                    <Text value={a.username} onChange={(username) => set({ username })} />
                  </Field>
                  <Field label="Applicant no.">
                    <Text value={a.applicantNumber} onChange={(applicantNumber) => set({ applicantNumber })} />
                  </Field>
                </Row>
                <Field label="Created">
                  <DateInput value={a.createdAt} onChange={(createdAt) => set({ createdAt })} />
                </Field>
                <Field label={a.passwordGenerated ? "Password (generated)" : "Password"}>
                  <PasswordCell value={a.password} onChange={(password) => set({ password, passwordGenerated: false })} />
                </Field>
              </>
            )}
          />
        </>
      )}
    </div>
  );
}
