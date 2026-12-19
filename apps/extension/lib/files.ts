/** File helpers: page counting now; compress/merge in milestone 3. */

export const MB = 1024 * 1024;

export async function pdfPageCount(bytes: ArrayBuffer): Promise<number | undefined> {
  try {
    const { PDFDocument } = await import("pdf-lib");
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    return doc.getPageCount();
  } catch {
    return undefined;
  }
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < MB) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / MB).toFixed(1)} MB`;
}

export const uid = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();
