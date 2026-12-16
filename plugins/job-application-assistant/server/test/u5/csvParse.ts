// A small RFC 4180 reader written for the tests, separate from the writer (U5-TEST-3, NFR Design
// section 8). It reads UTF-8 bytes with an optional byte order mark, rows ending in CRLF, and
// quoted cells with doubled quote marks, and fails on anything else.

/** Reads the file's rows; every row, the last included, must end with CRLF. */
export function parseCsv(bytes: Uint8Array): string[][] {
  let text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  if (text.startsWith("\uFEFF")) text = text.slice(1);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let i = 0;
  let atCellStart = true;
  while (i < text.length) {
    const ch = text[i]!;
    if (atCellStart && ch === '"') {
      // A quoted cell: runs to the closing quote; "" is one quote mark.
      i++;
      for (;;) {
        if (i >= text.length) throw new Error("unclosed quoted cell");
        if (text[i] === '"') {
          if (text[i + 1] === '"') {
            cell += '"';
            i += 2;
            continue;
          }
          i++;
          break;
        }
        cell += text[i];
        i++;
      }
      atCellStart = false;
      const next = text[i];
      if (next !== "," && next !== "\r")
        throw new Error("text after a closing quote");
      continue;
    }
    if (ch === ",") {
      row.push(cell);
      cell = "";
      atCellStart = true;
      i++;
    } else if (ch === "\r") {
      if (text[i + 1] !== "\n") throw new Error("CR without LF");
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      atCellStart = true;
      i += 2;
    } else if (ch === "\n" || ch === '"') {
      throw new Error("bare LF or quote mark in an unquoted cell");
    } else {
      cell += ch;
      atCellStart = false;
      i++;
    }
  }
  if (!atCellStart || cell !== "" || row.length > 0)
    throw new Error("the last row does not end with CRLF");
  return rows;
}

/** NFR-5.3 re-import: a cell that starts with the guard `'` loses exactly that one character. */
export const unguard = (cell: string): string =>
  cell.startsWith("'") ? cell.slice(1) : cell;
