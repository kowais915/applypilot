import { useState } from "react";
import { formatGermanGrade, type Degree, type LanguageTest, type Profile as P, type School, type WorkExperience } from "@applypilot/core";
import { useData } from "@/lib/store";
import { uid } from "@/lib/files";
import { Card, CountrySelect, cx, DateInput, EMAIL, Field, ListEditor, MonthYearInput, Num, Row, Select, Text, ValidatedText, YesNo } from "./ui";

const SECTIONS = [
  ["personal", "Personal"],
  ["schooling", "School"],
  ["degrees", "Degrees"],
  ["language", "Language"],
  ["work", "Work"],
] as const;
type SectionId = (typeof SECTIONS)[number][0];

export function Profile() {
  const [tab, setTab] = useState<SectionId>("personal");
  const [data, update] = useData();
  const profile = data.profile;
  const setProfile = (fn: (p: P) => P) => update((d) => ({ ...d, profile: fn(d.profile) }));

  return (
    <div className="space-y-3">
      <nav className="flex gap-1 overflow-x-auto rounded-lg border border-line bg-white p-1">
        {SECTIONS.map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={cx("flex-1 rounded-md px-2 py-1 text-[12px] font-medium", tab === id ? "bg-ink text-paper" : "text-muted hover:text-ink")}
          >
            {label}
          </button>
        ))}
      </nav>
      {tab === "personal" && <Personal profile={profile} set={setProfile} />}
      {tab === "personal" && data.learned.length > 0 && (
        <Card title="Answers learned from you">
          <p className="text-[12px] text-muted">Questions your profile has no field for. ApplyPilot fills them on any portal that asks the same thing.</p>
          {data.learned.map((a) => (
            <div key={a.id} className="flex items-center gap-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12px] text-muted">{a.label}</span>
                <input value={a.value} onChange={(e) => update((d) => ({ ...d, learned: d.learned.map((x) => (x.id === a.id ? { ...x, value: e.target.value } : x)) }))} />
              </span>
              <button className="text-[12px] underline" onClick={() => update((d) => ({ ...d, learned: d.learned.filter((x) => x.id !== a.id) }))}>
                Delete
              </button>
            </div>
          ))}
        </Card>
      )}
      {tab === "schooling" && (
        <ListEditor<School>
          noun="school"
          items={profile.schools}
          onChange={(schools) => setProfile((p) => ({ ...p, schools }))}
          make={() => ({ id: uid(), period: {} })}
          title={(s, i) => s.name || `School ${i + 1}`}
          render={(s, set) => <SchoolForm s={s} set={set} />}
        />
      )}
      {tab === "degrees" && (
        <ListEditor<Degree>
          noun="degree"
          items={profile.degrees}
          onChange={(degrees) => setProfile((p) => ({ ...p, degrees }))}
          make={() => ({ id: uid(), period: {} })}
          title={(d, i) => [d.degreeType, d.subject].filter(Boolean).join(" · ") || `Degree ${i + 1}`}
          render={(d, set) => <DegreeForm d={d} set={set} />}
        />
      )}
      {tab === "language" && (
        <ListEditor<LanguageTest>
          noun="language test"
          items={profile.languageTests}
          onChange={(languageTests) => setProfile((p) => ({ ...p, languageTests }))}
          make={() => ({ id: uid(), type: "ielts_academic", language: "en", bands: {} })}
          title={(t) => `${LANG_TESTS.find(([k]) => k === t.type)?.[1] ?? t.type}${t.overall ? ` · ${t.overall}` : ""}`}
          render={(t, set) => <LanguageForm t={t} set={set} />}
        />
      )}
      {tab === "work" && (
        <ListEditor<WorkExperience>
          noun="position"
          items={profile.work}
          onChange={(work) => setProfile((p) => ({ ...p, work }))}
          make={() => ({ id: uid(), period: {} })}
          title={(w, i) => [w.role, w.employer].filter(Boolean).join(" @ ") || `Position ${i + 1}`}
          render={(w, set) => <WorkForm w={w} set={set} />}
        />
      )}
    </div>
  );
}

function Personal({ profile, set }: { profile: P; set: (fn: (p: P) => P) => void }) {
  const p = profile.personal;
  const sp = (patch: Partial<P["personal"]>) => set((x) => ({ ...x, personal: { ...x.personal, ...patch } }));
  const sa = (patch: Partial<P["personal"]["address"]>) => sp({ address: { ...p.address, ...patch } });
  const at = profile.applicantType;
  const sat = (patch: Partial<P["applicantType"]>) => set((x) => ({ ...x, applicantType: { ...x.applicantType, ...patch } }));

  return (
    <div className="space-y-3">
      <Card title="Identity — exactly as in passport">
        <Row>
          <Field label="Salutation">
            <Select value={p.salutation} onChange={(v) => sp({ salutation: v })} options={[["mr", "Mr / Herr"], ["ms", "Ms / Frau"], ["mx", "Mx / Divers"], ["none", "None"]]} />
          </Field>
          <Field label="Gender">
            <Select value={p.gender} onChange={(v) => sp({ gender: v })} options={[["male", "Male"], ["female", "Female"], ["diverse", "Diverse"], ["unspecified", "Not specified"]]} />
          </Field>
        </Row>
        <Field label="First name(s)" warn={!p.firstNames}>
          <Text value={p.firstNames} onChange={(v) => sp({ firstNames: v })} />
        </Field>
        <Row>
          <Field label="Last name" warn={!p.lastName}>
            <Text value={p.lastName} onChange={(v) => sp({ lastName: v })} />
          </Field>
          <Field label="Academic title">
            <Text value={p.academicTitle} onChange={(v) => sp({ academicTitle: v })} placeholder="optional" />
          </Field>
        </Row>
        <Row>
          <Field label="Date of birth" warn={!p.dateOfBirth}>
            <DateInput value={p.dateOfBirth} onChange={(v) => sp({ dateOfBirth: v })} />
          </Field>
          <Field label="Place of birth">
            <Text value={p.placeOfBirth} onChange={(v) => sp({ placeOfBirth: v })} />
          </Field>
        </Row>
        <Row>
          <Field label="Country of birth">
            <CountrySelect value={p.countryOfBirth} onChange={(v) => sp({ countryOfBirth: v })} />
          </Field>
          <Field label="Nationality" warn={!p.nationality}>
            <CountrySelect value={p.nationality} onChange={(v) => sp({ nationality: v })} />
          </Field>
        </Row>
        <Row>
          <Field label="Second nationality">
            <CountrySelect value={p.secondNationality} onChange={(v) => sp({ secondNationality: v })} placeholder="None" />
          </Field>
          <Field label="Birth name" hint="Only if different">
            <Text value={p.birthName} onChange={(v) => sp({ birthName: v })} />
          </Field>
        </Row>
        <Field label="Passport number" hint="Optional. Only filled where a portal asks for it.">
          <Text value={p.passportNumber} onChange={(v) => sp({ passportNumber: v })} />
        </Field>
      </Card>

      <Card title="Contact">
        <Field label="Email" warn={!p.email}>
          <ValidatedText type="email" pattern={EMAIL} value={p.email} onChange={(v) => sp({ email: v })} />
        </Field>
        <Field label="Phone" hint="International format, e.g. +92 300 1234567">
          <Text type="tel" value={p.phone} onChange={(v) => sp({ phone: v })} />
        </Field>
        <Row>
          <Field label="Street">
            <Text value={p.address.street} onChange={(v) => sa({ street: v })} />
          </Field>
          <Field label="House no.">
            <Text value={p.address.houseNumber} onChange={(v) => sa({ houseNumber: v })} />
          </Field>
        </Row>
        <Field label="Address addition" hint="c/o, flat or room number">
          <Text value={p.address.addressLine2} onChange={(v) => sa({ addressLine2: v })} />
        </Field>
        <Row>
          <Field label="Postal code">
            <Text value={p.address.postalCode} onChange={(v) => sa({ postalCode: v })} />
          </Field>
          <Field label="City">
            <Text value={p.address.city} onChange={(v) => sa({ city: v })} />
          </Field>
        </Row>
        <Row>
          <Field label="State / province">
            <Text value={p.address.state} onChange={(v) => sa({ state: v })} />
          </Field>
          <Field label="Country">
            <CountrySelect value={p.address.country} onChange={(v) => sa({ country: v })} />
          </Field>
        </Row>
        <Field label="Portal language">
          <Select value={p.preferredLanguage} onChange={(v) => sp({ preferredLanguage: v ?? "en" })} options={[["en", "English"], ["de", "Deutsch"]]} />
        </Field>
      </Card>

      <Card title="Applicant type (registration pages)">
        <Row>
          <Field label="Education outside Germany?">
            <YesNo value={at.foreignEducation} onChange={(v) => sat({ foreignEducation: v })} />
          </Field>
          <Field label="German HZB?">
            <YesNo value={at.germanHzb} onChange={(v) => sat({ germanHzb: v })} />
          </Field>
        </Row>
      </Card>
    </div>
  );
}

function PeriodFields({ period, set }: { period: { from?: string; to?: string }; set: (p: { from?: string; to?: string }) => void }) {
  return (
    <Row>
      <Field label="From">
        <MonthYearInput value={period.from} onChange={(from) => set({ ...period, from })} />
      </Field>
      <Field label="To">
        <MonthYearInput value={period.to} onChange={(to) => set({ ...period, to })} placeholder="MM/YYYY or empty" />
      </Field>
    </Row>
  );
}

function SchoolForm({ s, set }: { s: School; set: (p: Partial<School>) => void }) {
  return (
    <>
      <PeriodFields period={s.period} set={(period) => set({ period })} />
      <Field label="School name">
        <Text value={s.name} onChange={(name) => set({ name })} />
      </Field>
      <Row>
        <Field label="Location">
          <Text value={s.location} onChange={(location) => set({ location })} />
        </Field>
        <Field label="Country">
          <CountrySelect value={s.country} onChange={(country) => set({ country })} />
        </Field>
      </Row>
      <Row>
        <Field label="Certificate name" hint="e.g. HSSC, A-Levels">
          <Text value={s.certificateName} onChange={(certificateName) => set({ certificateName })} />
        </Field>
        <Field label="Certificate date">
          <DateInput value={s.certificateDate} onChange={(certificateDate) => set({ certificateDate })} />
        </Field>
      </Row>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Marks">
          <Num value={s.marksObtained} onChange={(marksObtained) => set({ marksObtained })} />
        </Field>
        <Field label="Out of">
          <Num value={s.marksTotal} onChange={(marksTotal) => set({ marksTotal })} />
        </Field>
        <Field label="Min. pass">
          <Num value={s.minimumPassingMarks} onChange={(minimumPassingMarks) => set({ minimumPassingMarks })} />
        </Field>
      </div>
    </>
  );
}

function DegreeForm({ d, set }: { d: Degree; set: (p: Partial<Degree>) => void }) {
  let german: string | null = null;
  if (d.grade !== undefined && d.scaleMax !== undefined && d.scaleMin !== undefined && d.scaleMax !== d.scaleMin) {
    german = formatGermanGrade(d.grade, d.scaleMax, d.scaleMin);
  }
  return (
    <>
      <Field label="Institution">
        <Text value={d.institution} onChange={(institution) => set({ institution })} />
      </Field>
      <Row>
        <Field label="Location">
          <Text value={d.location} onChange={(location) => set({ location })} />
        </Field>
        <Field label="Country">
          <CountrySelect value={d.country} onChange={(country) => set({ country })} />
        </Field>
      </Row>
      <Row>
        <Field label="Degree type">
          <Text value={d.degreeType} onChange={(degreeType) => set({ degreeType })} placeholder="Bachelor of Science" />
        </Field>
        <Field label="Subject">
          <Text value={d.subject} onChange={(subject) => set({ subject })} />
        </Field>
      </Row>
      <PeriodFields period={d.period} set={(period) => set({ period })} />
      <Row>
        <Field label="Completed?">
          <YesNo value={d.completed} onChange={(completed) => set({ completed })} />
        </Field>
        <Field label="Graduation date">
          <DateInput value={d.graduationDate} onChange={(graduationDate) => set({ graduationDate })} />
        </Field>
      </Row>
      <Row>
        <Field label="Credits">
          <Num value={d.credits} onChange={(credits) => set({ credits })} />
        </Field>
        <Field label="Credit system">
          <Select value={d.creditSystem} onChange={(creditSystem) => set({ creditSystem })} options={[["ects", "ECTS"], ["credit_hours", "Credit hours"], ["other", "Other"]]} />
        </Field>
      </Row>
      <Field label="Credit explanation" hint="Used in comment fields, e.g. “136 credit hours ≈ 240 ECTS per university letter”.">
        <Text value={d.creditExplanation} onChange={(creditExplanation) => set({ creditExplanation })} />
      </Field>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Grade">
          <Num value={d.grade} onChange={(grade) => set({ grade })} />
        </Field>
        <Field label="Best (max)">
          <Num value={d.scaleMax} onChange={(scaleMax) => set({ scaleMax })} placeholder="4.0" />
        </Field>
        <Field label="Min. pass">
          <Num value={d.scaleMin} onChange={(scaleMin) => set({ scaleMin })} placeholder="2.0" />
        </Field>
      </div>
      <div className="flex items-center justify-between rounded-md bg-mark/30 px-3 py-2">
        <span className="text-[12.5px] font-medium">German grade (Bavarian formula)</span>
        <span className="font-mono text-base font-semibold">{german ?? "—"}</span>
      </div>
    </>
  );
}

const LANG_TESTS = [
  ["ielts_academic", "IELTS Academic"],
  ["toefl_ibt", "TOEFL iBT"],
  ["pte_academic", "PTE Academic"],
  ["duolingo", "Duolingo"],
  ["cambridge", "Cambridge"],
  ["moi", "Medium of instruction"],
  ["testdaf", "TestDaF"],
  ["dsh", "DSH"],
  ["goethe", "Goethe"],
  ["telc", "telc"],
  ["other", "Other"],
] as const;

function LanguageForm({ t, set }: { t: LanguageTest; set: (p: Partial<LanguageTest>) => void }) {
  const sb = (patch: Partial<LanguageTest["bands"]>) => set({ bands: { ...t.bands, ...patch } });
  return (
    <>
      <Row>
        <Field label="Test">
          <Select value={t.type} onChange={(type) => set({ type: type ?? "other" })} options={LANG_TESTS} />
        </Field>
        <Field label="Overall">
          <Text value={t.overall} onChange={(overall) => set({ overall })} placeholder="7.5 / C1 / 105" />
        </Field>
      </Row>
      <div className="grid grid-cols-4 gap-2">
        {(["reading", "listening", "writing", "speaking"] as const).map((b) => (
          <Field key={b} label={b.slice(0, 1).toUpperCase()}>
            <Text value={t.bands[b]} onChange={(v) => sb({ [b]: v })} />
          </Field>
        ))}
      </div>
      <Field label="Test date">
        <DateInput value={t.testDate} onChange={(testDate) => set({ testDate })} />
      </Field>
      <Field label="Notes" hint="e.g. which universities accept it if expired">
        <textarea rows={2} value={t.notes ?? ""} onChange={(e) => set({ notes: e.target.value || undefined })} />
      </Field>
    </>
  );
}

function WorkForm({ w, set }: { w: WorkExperience; set: (p: Partial<WorkExperience>) => void }) {
  return (
    <>
      <Row>
        <Field label="Employer">
          <Text value={w.employer} onChange={(employer) => set({ employer })} />
        </Field>
        <Field label="Role">
          <Text value={w.role} onChange={(role) => set({ role })} />
        </Field>
      </Row>
      <Row>
        <Field label="Location">
          <Text value={w.location} onChange={(location) => set({ location })} />
        </Field>
        <Field label="Country">
          <CountrySelect value={w.country} onChange={(country) => set({ country })} />
        </Field>
      </Row>
      <PeriodFields period={w.period} set={(period) => set({ period })} />
      <Field label="Full-time?">
        <YesNo value={w.fullTime} onChange={(fullTime) => set({ fullTime })} />
      </Field>
      <Field label="Description">
        <textarea rows={3} value={w.description ?? ""} onChange={(e) => set({ description: e.target.value || undefined })} />
      </Field>
    </>
  );
}
