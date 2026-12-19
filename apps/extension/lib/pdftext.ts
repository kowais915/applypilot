/** Text from a PDF, page by page, lines preserved. Scanned PDFs return "" (no OCR yet). */
import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export async function pdfText(bytes: ArrayBuffer, maxPages = 6): Promise<{ text: string; pages: number }> {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes.slice(0)) }).promise;
  const out: string[] = [];
  for (let i = 1; i <= Math.min(doc.numPages, maxPages); i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    let lastY: number | null = null;
    let line = "";
    for (const it of content.items) {
      if (!("str" in it)) continue;
      const y = Math.round(it.transform[5] as number);
      if (lastY !== null && Math.abs(y - lastY) > 3) {
        out.push(line.trim());
        line = "";
      }
      line += (line && !line.endsWith(" ") && !it.str.startsWith(" ") ? " " : "") + it.str;
      lastY = y;
    }
    if (line.trim()) out.push(line.trim());
    out.push("");
  }
  const pages = doc.numPages;
  await doc.destroy();
  return { text: out.join("\n"), pages };
}
