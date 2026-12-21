import { useRef, useState } from "react";
import { DOCUMENT_LABEL_NAMES, DocumentLabel, extractProfile, type DocText, type DocumentMeta, type Profile } from "@applypilot/core";
import { useData, useStore } from "@/lib/store";
import { formatBytes, MB, nowIso, pdfPageCount } from "@/lib/files";
import { storeFile } from "@/lib/docs";
import { pdfText } from "@/lib/pdftext";
import { applyHits } from "@/lib/prefill";
import { Button, Card, Empty, Select } from "./ui";

const LABEL_OPTIONS = DocumentLabel.options.map((l) => [l, DOCUMENT_LABEL_NAMES[l]] as const);
const INDEXED: DocumentLabel[] = ["lor", "school_certificate"];
const PER_PROGRAMME: DocumentLabel[] = ["motivation_letter", "supplementary_form"];

export function Documents() {
  const [data, update] = useData();
  const { vault } = useStore();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  /** what the last upload added to the profile, with the profile as it was before (for Undo) */
  const [filled, setFilled] = useState<{ fields: [string, string][]; before: Profile; unread: string[] } | null>(null);

  const setDocs = (fn: (d: DocumentMeta[]) => DocumentMeta[]) => update((v) => ({ ...v, documents: fn(v.documents) }));

  async function add(files: FileList | null) {
    if (!files || !vault) return;
    setBusy(true);
    setErr(null);
    try {
      const added: DocumentMeta[] = [];
      const texts: DocText[] = [];
      const unread: string[] = [];
      for (const f of Array.from(files)) {
        if (f.size > 50 * MB) {
          setErr(`${f.name} is over 50 MB and was skipped.`);
          continue;
        }
        const isPdf = f.name.toLowerCase().endsWith(".pdf");
        // read the text (as setup does), so the type is guessed from the content and the profile can be filled
        let text = "";
        let pages: number | undefined;
        if (isPdf) {
          try {
            const r = await pdfText(await f.arrayBuffer());
            text = r.text;
            pages = r.pages;
          } catch {
            pages = await pdfPageCount(await f.arrayBuffer());
          }
        }
        const meta = await storeFile(vault, f, text, pages);
        if (!meta) continue;
        added.push(meta);
        if (text.trim().length > 40) texts.push({ fileName: f.name, label: meta.label, text });
        else if (isPdf) unread.push(f.name);
      }
      const hits = texts.length ? extractProfile(texts) : [];
      // the list to show comes from a snapshot; the store update itself stays a pure function
      const fresh = (docs: DocumentMeta[]) => {
        const known = new Set(docs.map((x) => x.sha256));
        return added.filter((a) => !known.has(a.sha256));
      };
      if (fresh(data.documents).length < added.length) setErr("Skipped duplicates you already uploaded.");
      const preview = applyHits({ ...data, documents: [...data.documents, ...fresh(data.documents)] }, hits);
      const fields = Object.entries(preview.sources)
        .filter((e): e is [string, string] => !!e[1])
        .map(([k, src]) => [fieldName(k), src] as [string, string]);
      // fill only empty profile fields; never overwrite what's there
      update((v) => applyHits({ ...v, documents: [...v.documents, ...fresh(v.documents)] }, hits).data);
      setFilled({ fields, before: data.profile, unread });
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function open(doc: DocumentMeta) {
    const f = await vault?.getFile(doc.id, doc.fileName, doc.mimeType);
    if (f) window.open(URL.createObjectURL(f), "_blank");
  }

  async function remove(doc: DocumentMeta) {
    await vault?.deleteBlob(doc.id);
    setDocs((d) => d.filter((x) => x.id !== doc.id));
  }

  const patch = (id: string, p: Partial<DocumentMeta>) => setDocs((d) => d.map((x) => (x.id === id ? { ...x, ...p, updatedAt: nowIso() } : x)));
  const docs = data.documents;

  const undoFilled = () => {
    if (!filled) return;
    const before = filled.before;
    update((v) => ({ ...v, profile: before }));
    setFilled(null);
  };

  return (
    <div className="space-y-3">
      <div
        className="rounded-lg border-2 border-dashed border-line bg-white p-5 text-center"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void add(e.dataTransfer.files);
        }}
      >
        <p className="font-medium">Drop PDFs here</p>
        <p className="mb-3 text-[12px] text-muted">Encrypted on this device. Nothing is uploaded anywhere.</p>
        <input ref={input} type="file" multiple accept="application/pdf,image/*" className="hidden" onChange={(e) => void add(e.target.files)} />
        <Button onClick={() => input.current?.click()} disabled={busy}>
          {busy ? "Encrypting…" : "Choose files"}
        </Button>
      </div>
      {filled && (filled.fields.length > 0 || filled.unread.length > 0) && (
        <Card
          title={filled.fields.length ? `Added to your profile (${filled.fields.length})` : "Couldn't read"}
          actions={
            filled.fields.length ? (
              <button className="text-[12px] font-semibold underline" onClick={undoFilled}>
                Undo
              </button>
            ) : undefined
          }
        >
          {filled.fields.length > 0 && (
            <ul className="space-y-0.5 text-[12.5px]">
              {filled.fields.map(([f, src]) => (
                <li key={f} className="flex justify-between gap-2">
                  <span>{f}</span>
                  <span className="truncate text-muted">from {src}</span>
                </li>
              ))}
            </ul>
          )}
          {filled.fields.length > 0 && <p className="text-[12px] text-muted">Only empty fields were filled. Check them in Profile.</p>}
          {filled.unread.length > 0 && <p className="text-[12px] text-muted">{filled.unread.join(", ")}: scanned, so there's no text to read. Saved as is.</p>}
        </Card>
      )}
      {err && <p className="text-[12px] text-warn">{err}</p>}

      {docs.length === 0 ? (
        <Empty>Add your degree, transcript, CV, language certificate and LORs.</Empty>
      ) : (
        <Card title={`${docs.length} document${docs.length === 1 ? "" : "s"}`}>
          {docs.map((d) => (
            <div key={d.id} className="rounded-md border border-line bg-white p-2.5">
              <div className="mb-2 flex items-start justify-between gap-2">
                <button className="truncate text-left font-medium hover:underline" title={d.fileName} onClick={() => void open(d)}>
                  {d.fileName}
                </button>
                <span className="shrink-0 font-mono text-[11px] text-muted">
                  {formatBytes(d.sizeBytes)}
                  {d.pageCount ? ` · ${d.pageCount}p` : ""}
                  {d.sizeBytes > 2 * MB && <span title="Some HISinOne portals cap uploads at 2 MB; it will be compressed during the run."> · ⚠️ &gt;2MB</span>}
                </span>
              </div>
              <div className="grid grid-cols-[1fr_auto_auto] items-center gap-2">
                <Select value={d.label} onChange={(label) => patch(d.id, { label: label ?? "other" })} options={LABEL_OPTIONS} />
                {INDEXED.includes(d.label) ? (
                  <input
                    type="number"
                    min={1}
                    className="!w-14"
                    title="Number (LOR 1, LOR 2…)"
                    value={d.index ?? ""}
                    onChange={(e) => patch(d.id, { index: e.target.valueAsNumber || undefined })}
                  />
                ) : (
                  <span />
                )}
                <Button variant="danger" onClick={() => void remove(d)}>
                  ✕
                </Button>
              </div>
              {PER_PROGRAMME.includes(d.label) && (
                <div className="mt-2">
                  <Select
                    placeholder="For programme…"
                    value={d.programmeId}
                    onChange={(programmeId) => patch(d.id, { programmeId })}
                    options={data.programmes.map((p) => [p.id, `${p.university} — ${p.name}`] as const)}
                  />
                </div>
              )}
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}

const NAMES: Record<string, string> = {
  firstNames: "First names", lastName: "Surname", email: "Email", phone: "Phone", dateOfBirth: "Date of birth", placeOfBirth: "Place of birth",
  nationality: "Nationality", countryOfBirth: "Country of birth", gender: "Gender", street: "Street", postalCode: "Postcode", city: "City", country: "Country",
  institution: "University", subject: "Subject", degree: "Degree", title: "Degree title", grade: "Grade", gradeBest: "Best possible grade", gradePass: "Lowest passing grade",
  graduationDate: "Graduation date", credits: "Credits (ECTS)", language: "Language test",
};
/** "personal.address.city" → "City" */
function fieldName(key: string): string {
  const last = key.split(".").pop() ?? key;
  return NAMES[last] ?? last.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
}
