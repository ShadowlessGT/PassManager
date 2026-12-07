import { SMART_TEXT_LIMIT } from './smartImport';

export async function readLocalPdf(file: File): Promise<{text: string; emptyPages: number}> {
  if (file.size > 10_000_000) throw new Error('PDF zu groß (maximal 10 MB).');
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const worker = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    useWorkerFetch: false, useWasm: false, disableFontFace: true,
    disableAutoFetch: true, disableStream: true, stopAtErrors: true
  });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 50) throw new Error('PDF hat mehr als 50 Seiten. Bitte aufteilen.');
    const pages: string[] = [];
    let total = 0, emptyPages = 0;
    for (let i=1; i<=pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      try {
        const content = await page.getTextContent();
        let text = '', lastY: number | undefined, lastX: number | undefined;
        for (const item of content.items) {
          if (!('str' in item)) continue;
          const y = item.transform[5], x = item.transform[4];
          if (lastY !== undefined && (Math.abs(y-lastY)>2 || (lastX !== undefined && x < lastX-10)) && !text.endsWith('\n')) text += '\n';
          else if (text && !text.endsWith('\n') && !/\s$/u.test(text)) text += ' ';
          text += item.str;
          if (item.hasEOL) text += '\n';
          lastY = y; lastX = x;
          if (total + text.length > SMART_TEXT_LIMIT) throw new Error('PDF enthält zu viel Text. Bitte aufteilen.');
        }
        total += text.length + 3;
        if (!text.trim()) emptyPages++;
        pages.push(text);
      } finally { page.cleanup(); }
    }
    if (emptyPages === pdf.numPages) throw new Error('Kein durchsuchbarer PDF-Text gefunden. Bei eingescannten Seiten bitte die Bilderkennung verwenden.');
    return { text: pages.join('\n\f\n'), emptyPages };
  } finally { await task.destroy(); }
}
