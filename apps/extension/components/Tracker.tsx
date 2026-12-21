import { useState } from "react";
import { ApplicationStatus, sortByPreference, type Account, type Application, type Programme } from "@applypilot/core";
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

const DAAD_SEARCH = "https://www2.daad.de/deutschland/studienangebote/international-programmes/en/result/?degree%5B%5D=2&lang%5B%5D=2&display=list";

function NcBadge({ a }: { a?: Programme["admission"] }) {
  if (!a) return null;
  const [cls, text] = a === "open" ? ["bg-[#dcf5e3] text-[#0d5a26]", "No NC"] : a === "nc" ? ["bg-[#fde1df] text-[#8a1c12]", "NC"] : ["bg-line text-muted", "NC ?"];
  return <span className={cx("mr-1.5 inline-block rounded-full px-1.5 py-px align-[1px] text-[10.5px] font-bold", cls)}>{text}</span>;
}

/** Read-only facts copied from DAAD, with links back. */
function Facts({ p }: { p: Programme }) {
  const rows: [string, string | undefined][] = [
    ["City", p.city],
    ["Language", p.language],
    ["Starts", p.beginning],
    ["Duration", p.duration],
    ["Tuition", p.tuition],
    ["Semester fee", p.semesterContribution],
    ["Application periods", p.applicationPeriods],
    ["Requirements", p.academicRequirements],
    ["Language level", p.languageRequirements],
  ];
  return (
    <div className="space-y-1.5 rounded-md bg-paper/60 p-2.5 text-[12px]">
      <p className={cx("font-medium", p.admission === "open" ? "text-[#0d5a26]" : p.admission === "nc" ? "text-[#8a1c12]" : "text-muted")}>
        {p.admission === "open" ? "No NC: admission isn't limited by places." : p.admission === "nc" ? "NC: places are limited, so admission is competitive." : "The listing doesn't say whether there's an NC. Check the university's page."}
        {p.admissionNote && <span className="block font-normal text-muted">“{p.admissionNote}”</span>}
      </p>
      {rows.filter(([, v]) => v).map(([k, v]) => (
        <details key={k} className="group/f">
          <summary className="flex cursor-pointer list-none gap-2">
            <span className="w-[92px] shrink-0 text-muted">{k}</span>
            <span className="min-w-0 truncate group-open/f:whitespace-normal">{v}</span>
          </summary>
        </details>
      ))}
      <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1">
        {p.sourceUrl && <a className="font-semibold underline" href={p.sourceUrl} target="_blank" rel="noreferrer">DAAD page</a>}
        {p.website && <a className="font-semibold underline" href={p.website} target="_blank" rel="noreferrer">Programme website</a>}
        {p.contactEmail && <a className="underline" href={`mailto:${p.contactEmail}`}>{p.contactEmail}</a>}
      </div>
    </div>
  );
}

export function Tracker() {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("programmes");
  const [data, update] = useData();
  const [hideNc, setHideNc] = useState(false);
  const fromDaad = data.programmes.some((p) => p.source === "daad");
  const ncCount = data.programmes.filter((p) => p.admission === "nc").length;
  const shown = sortByPreference(data.programmes).filter((p) => !(hideNc && p.admission === "nc"));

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
        <>
          {!fromDaad && (
            <p className="rounded-md bg-mark/30 px-3 py-2 text-[12px]">
              Find programmes on{" "}
              <a className="font-semibold underline" href={DAAD_SEARCH} target="_blank" rel="noreferrer">DAAD International Programmes</a>{" "}
              and press <b>Add to ApplyPilot</b> on any of them. Deadlines, fees, requirements and NC come with it.
            </p>
          )}
          {ncCount > 0 && (
            <label className="flex items-center justify-between text-[12px] text-muted">
              <span>No NC first, then the soonest deadline.</span>
              <span className="flex items-center gap-1.5">
                <input type="checkbox" checked={hideNc} onChange={(e) => setHideNc(e.target.checked)} /> Hide NC ({ncCount})
              </span>
            </label>
          )}
          <ListEditor<Programme>
            noun="programme"
            openLast={!fromDaad}
            items={shown}
            onChange={(next) =>
              update((d) => {
                // the list may be filtered/sorted: apply edits and removals by id, keep hidden ones
                const byId = new Map(next.map((p) => [p.id, p]));
                const kept = d.programmes.filter((p) => byId.has(p.id) || !shown.some((x) => x.id === p.id)).map((p) => byId.get(p.id) ?? p);
                const added = next.filter((p) => !d.programmes.some((x) => x.id === p.id));
                return { ...d, programmes: [...kept, ...added] };
              })
            }
            make={() => ({ id: uid(), university: "", name: "", requiredDocuments: [], source: "manual" })}
            title={(p, i) => (
              <>
                <NcBadge a={p.admission} />
                {p.university || p.name ? `${p.university}${p.city && !p.university.includes(p.city) ? `, ${p.city}` : ""} — ${p.name}` : `Programme ${i + 1}`}
              </>
            )}
            render={(p, set) => (
              <>
                {p.source === "daad" && <Facts p={p} />}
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
                <Field label="Notes">
                  <textarea rows={2} value={p.notes ?? ""} onChange={(e) => set({ notes: e.target.value || undefined })} />
                </Field>
              </>
            )}
          />
        </>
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
