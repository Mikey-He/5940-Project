# U2 Profile, Preferences and Answers - Tech Stack Decisions

**Unit**: U2 Profile, Preferences and Answers (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Requirements
**Sources**: U1 `tech-stack-decisions.md` (the baseline), U2 NFR Requirements plan Q1-Q11 (Mikey He, 2026-12-16), U2 `nfr-requirements.md`

U2 uses U1's stack unchanged: Node.js 22.13.0 or later (CI on 22.13.0 and 26.15.0), TypeScript, ES modules, built-in `node:sqlite`, `@modelcontextprotocol/sdk` and `zod` as the only runtime dependencies, esbuild, Vitest with v8 coverage, fast-check, ESLint and Prettier, at the exact versions pinned in U1. **U2 adds no package**, runtime or dev; `package.json` and `package-lock.json` are not changed by U2.

## 1. What U2 Uses

| Need | Choice | Rationale | Rejected alternatives |
| --- | --- | --- | --- |
| SHA-256 of a registered file | `node:crypto` `createHash("sha256")`, fed from a `node:fs` read stream with 64 KB chunks | Built in; streaming keeps memory constant and does not block the process (U2-SCALE-2, U2-CONC-2, Q2 A) | Reading the whole file at once (Q2 B); a hashing package (a new dependency, U1-SEC-10) |
| File checks | `node:fs/promises` `stat` (regular file, size) before reading; one `open` and `read` of the first 5 bytes for the signature | Built in; the size and kind are checked before any content is read (U2-SEC-2) | `file-type` or similar packages (new dependency) |
| Read time limit | An `AbortController` (or timer) around the stream, stopping at 10 seconds | Built in; an online-only cloud file cannot hang the call (U2-AVAIL-1, Q3 A) | No limit (Q3 C) |
| PDF and DOCX recognition | First bytes `%PDF-` and the ZIP signature `PK` 0x03 0x04, with the extension | No parsing library needed (functional design Q9 A) | A PDF or DOCX library |
| Résumé extraction | Claude reads the PDF with its own file reading and sends the records; the server never parses a PDF | Keeps the server free of a PDF parser, its size and its security surface; U6-TEST-4 checks the result | `pdf-parse`, `pdfjs-dist` (new dependencies; a parser of untrusted files inside the server) |
| Text normalization | `String.prototype.normalize` (NFKC, NFD) and Unicode property regular expressions, as in U1's `normalizeLabel` | Built in; the same normalization as the label table | A diacritics or slug package |
| Calendar months for answer age | Plain `Date` arithmetic in UTC, clamping to the last day of the month | Built in; covered by property P-U2-7 and month-end example tests | A date library (new dependency) |
| Word count | `/\S+/g`, shared in `src/core/words.ts` with the U6 scorer | One function for the plugin and SC5 (functional design Q17 A) | Separate counters |
| Sensitive answers at rest | Stored like the rest of the profile, no column encryption | Q10 A: a key on the same laptop adds nothing; B would need a native module or a new dependency (U1-COMP-3, U1-SEC-10) | OS credential store with column encryption (Q10 B) |

## 2. Tests and Tools

| Need | Choice | Notes |
| --- | --- | --- |
| Coverage thresholds | Vitest v8 per-file thresholds: 80% lines for U2's modules, plus 90% branches for the sensitive guard (C9) | U2-TEST-1; replaces U1-TEST-1's 70% for U2's files only |
| Performance data | U1's performance test generator, extended with 1,000 answers, 200 profile records and a generated 10 MB file per document kind in a temporary folder | U2-SCALE-1, U2-PERF-1, U2-PERF-2; the file is generated in the test, never committed |
| Labeled sensitive wordings | A committed JSON file in `server/test/` with each wording, its expected label, where it was collected (the page's host) and who collected and who labeled it | U2-TEST-4; no personal data |
| Pipes and sockets | Created in a temporary folder on macOS and Ubuntu (`mkfifo`, a `node:net` server bound to a socket path, used only in tests) | U2-SEC-2. The test-only `node:net` use is allowed: U1-SEC-1's ESLint network restriction applies to `src/**/*.ts` only (checked in `eslint.config.mjs`, 2026-12-16), and the server never opens a socket |

## 3. Not Used

| Item | Why |
| --- | --- |
| Any new runtime or dev dependency | U1-SEC-10 and the scope rule: U2 needs nothing beyond Node's built-ins |
| PDF or DOCX parsing in the server | Claude extracts; the server only checks type, size and hash |
| Network access, including any check of cloud-sync status | U1-SEC-1; an online-only file is handled by the read time limit (U2-AVAIL-1) |
