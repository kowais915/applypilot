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
    let lastEnd: number | null = null;
    let line = "";
    for (const it of content.items) {
      if (!("str" in it)) continue;
      // ligature glyphs (ﬁ, ﬃ…) become plain letters
      const str = it.str.normalize("NFKC");
      const y = Math.round(it.transform[5] as number);
      const x = it.transform[4] as number;
      const h = Math.abs((it.transform[3] as number) || (it.transform[0] as number) || 10);
      if (lastY !== null && Math.abs(y - lastY) > 3) {
        out.push(line.trim());
        line = "";
        lastEnd = null;
      }
      // a space only where there is a visible gap, so "o" + "ffi" + "ce" stays "office"
      const gap = lastEnd === null ? Infinity : x - lastEnd;
      const touching = gap < h * 0.12;
      if (line && !line.endsWith(" ") && !str.startsWith(" ") && !touching) line += " ";
      line += str;
      lastY = y;
      if (str) lastEnd = x + ((it as { width?: number }).width ?? 0);
    }
    if (line.trim()) out.push(line.trim());
    out.push("");
  }
  const pages = doc.numPages;
  await doc.destroy();
  return { text: out.join("\n"), pages };
}
