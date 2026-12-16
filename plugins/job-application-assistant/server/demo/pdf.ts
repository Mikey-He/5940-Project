// Minimal PDF writer and reader for the fixture résumés and cover letters (U6 logical component
// L7; business-logic-model.md section 5; BR-DOC-1 to BR-DOC-9; U6-REL-4, U6-TEST-4). PDF 1.4,
// the built-in Helvetica and Helvetica-Bold fonts with WinAnsi encoding, one uncompressed
// content stream per page, fixed object order, and no CreationDate, ModDate, Info dictionary or
// document ID, so the same page always gives the same bytes on every system.
//
// Text is printable ASCII plus the en dash and the bullet, which both fonts have in WinAnsi, so
// a value is stored exactly as written and can be found again. Widths come from the fonts'
// published metrics (Adobe's Helvetica AFM files, units of 1/1000 em), which every PDF reader
// uses for the built-in fonts, so right-aligned text lines up without embedding a font.

export type PdfText = {
  x: number;
  /** Baseline, in points from the bottom of the page. */
  y: number;
  text: string;
  size: number;
  bold?: boolean;
};
export type PdfRule = { x1: number; x2: number; y: number; width: number };
export type PdfPage = { texts: PdfText[]; rules: PdfRule[] };

export const PAGE_WIDTH = 612;
export const PAGE_HEIGHT = 792;

// Widths of characters 32 to 126 (space to tilde).
const REGULAR = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278,
  278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584,
  584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556,
  833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278,
  278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222,
  500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500,
  500, 334, 260, 334, 584,
];
const BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278,
  278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584,
  584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611,
  833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333,
  278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278,
  556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556,
  500, 389, 280, 389, 584,
];
const EN_DASH = "–";
const BULLET = "•";
// WinAnsi codes of the two characters beyond ASCII, and their width in both fonts.
const EXTRA: Record<string, { code: number; width: number }> = {
  [EN_DASH]: { code: 0x96, width: 556 },
  [BULLET]: { code: 0x95, width: 350 },
};

const ALLOWED = /^[\x20-\x7e–•]*$/;

/** Thrown for text the writer cannot store exactly; the message never holds the text. */
export class PdfTextError extends Error {
  override name = "PdfTextError";
  constructor() {
    super("PDF text must be printable ASCII, an en dash or a bullet.");
  }
}

function check(text: string): void {
  if (!ALLOWED.test(text)) throw new PdfTextError();
}

/** The width of `text` in points at `size` (BR-DOC-2, BR-DOC-3: right-aligned dates). */
export function textWidth(text: string, size: number, bold = false): number {
  check(text);
  const table = bold ? BOLD : REGULAR;
  let units = 0;
  for (const ch of text) {
    units += EXTRA[ch]?.width ?? table[ch.charCodeAt(0) - 32] ?? 0;
  }
  return (units * size) / 1000;
}

function encode(text: string): string {
  check(text);
  return [...text]
    .map((ch) => {
      const extra = EXTRA[ch];
      if (extra !== undefined) return `\\${extra.code.toString(8)}`;
      return ch === "\\" || ch === "(" || ch === ")" ? `\\${ch}` : ch;
    })
    .join("");
}

/** Number with at most two decimals and no trailing zeros, so output does not depend on locale. */
function num(n: number): string {
  return String(Math.round(n * 100) / 100);
}

function contentStream(page: PdfPage): string {
  const ops: string[] = [];
  for (const r of page.rules) {
    ops.push(
      `${num(r.width)} w ${num(r.x1)} ${num(r.y)} m ${num(r.x2)} ${num(r.y)} l S`,
    );
  }
  for (const t of page.texts) {
    const font = t.bold === true ? "F2" : "F1";
    ops.push(
      `BT /${font} ${num(t.size)} Tf ${num(t.x)} ${num(t.y)} Td (${encode(t.text)}) Tj ET`,
    );
  }
  return `${ops.join("\n")}\n`;
}

/** Writes a PDF document with the given pages. */
export function writePdf(pages: readonly PdfPage[]): Uint8Array {
  // Objects: 1 catalog, 2 page tree, 3 and 4 fonts, then a page and its content per page.
  const objects: string[] = [];
  const pageRefs = pages.map((_, i) => `${5 + i * 2} 0 R`);
  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  objects.push(
    `<< /Type /Pages /Kids [${pageRefs.join(" ")}] /Count ${pages.length} >>`,
  );
  objects.push(
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  );
  objects.push(
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
  );
  pages.forEach((page, i) => {
    const content = contentStream(page);
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
        `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`,
    );
    objects.push(
      `<< /Length ${content.length} >>\nstream\n${content}endstream`,
    );
  });

  // The second line marks the file as binary (four bytes above 127), as PDF 1.4 recommends.
  let out = "%PDF-1.4\n%âãÏÓ\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets)
    out += `${String(offset).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  // Content streams are ASCII (the two extra characters are written as octal escapes) and the
  // header's binary marker is below 256, so latin1 gives one byte per character.
  return new Uint8Array(Buffer.from(out, "latin1"));
}

/**
 * The text runs of a PDF this writer made, in drawing order: the string operand of every `Tj`,
 * with escapes undone and the en dash and bullet decoded. Used by the text checks.
 */
export function readPdfLines(bytes: Uint8Array): string[] {
  const text = Buffer.from(bytes).toString("latin1");
  const lines: string[] = [];
  for (const m of text.matchAll(/\(((?:\\.|[^\\()])*)\)\s*Tj/g)) {
    lines.push(
      (m[1] ?? "").replace(/\\([0-7]{3}|.)/g, (_e, c: string) => {
        if (c.length === 3) {
          const code = parseInt(c, 8);
          return code === 0x96 ? EN_DASH : code === 0x95 ? BULLET : "";
        }
        return c;
      }),
    );
  }
  return lines;
}

/** Number of pages in a PDF this writer made. */
export function pageCount(bytes: Uint8Array): number {
  const m = /\/Count (\d+)/.exec(Buffer.from(bytes).toString("latin1"));
  return m === null ? 0 : Number(m[1]);
}
