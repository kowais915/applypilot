import { useRef, useState } from "react";
import { DOCUMENT_LABEL_NAMES, DocumentLabel, type DocumentMeta } from "@applypilot/core";
import { useData, useStore } from "@/lib/store";
import { formatBytes, MB, nowIso, pdfPageCount } from "@/lib/files";
import { storeFile } from "@/lib/docs";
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

  const setDocs = (fn: (d: DocumentMeta[]) => DocumentMeta[]) => update((v) => ({ ...v, documents: fn(v.documents) }));

  async function add(files: FileList | null) {
    if (!files || !vault) return;
    setBusy(true);
    setErr(null);
    try {
      const added: DocumentMeta[] = [];
      for (const f of Array.from(files)) {
        if (f.size > 50 * MB) {
          setErr(`${f.name} is over 50 MB and was skipped.`);
          continue;
        }
        const isPdf = f.name.toLowerCase().endsWith(".pdf");
        const meta = await storeFile(vault, f, "", isPdf ? await pdfPageCount(await f.arrayBuffer()) : undefined);
        if (meta) added.push(meta);
      }
      setDocs((d) => {
        const known = new Set(d.map((x) => x.sha256));
        const fresh = added.filter((a) => !known.has(a.sha256));
        if (fresh.length < added.length) setErr("Skipped duplicates you already uploaded.");
        return [...d, ...fresh];
      });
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
