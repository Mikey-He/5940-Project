// Lint gate (U1-MAINT-2) with the bans of nfr-design-patterns.md 5.4:
// no eval-like code, node:sqlite only in src/db.ts, no network modules or fetch in src/.
// U6 (NFR Requirements Q2 A, U6-REL-1): demo/ is under the node:sqlite ban too, so the scorer and
// the copy helper reach SQLite only through src/db.ts; the network ban stays on src/ only.
// U2 (NFR Design section 5): node:fs is banned in src/ outside files.ts, db.ts, log.ts, lifecycle.ts.
import js from "@eslint/js";
import tseslint from "typescript-eslint";

const networkModules = [
  "http",
  "https",
  "net",
  "tls",
  "dgram",
  "http2",
].flatMap((m) => [
  {
    name: m,
    message: "The plugin server opens no network connections (NFR-2.1).",
  },
  {
    name: `node:${m}`,
    message: "The plugin server opens no network connections (NFR-2.1).",
  },
]);
// U2 NFR Design section 5 (Q6 A): only src/files.ts reads the student's files; db.ts, log.ts and
// lifecycle.ts keep the access U1 already needs for the database, the log and the data folder.
const fsModules = ["fs", "fs/promises", "node:fs", "node:fs/promises"].map(
  (name) => ({
    name,
    message:
      "Only src/files.ts reads files (U2-SEC-1); db.ts, log.ts and lifecycle.ts are the U1 exceptions.",
  }),
);
const sqliteOutsideDb = {
  name: "node:sqlite",
  message: "Only src/db.ts may import node:sqlite (BR-DB-3).",
};

export default tseslint.config(
  { ignores: ["dist/**", "coverage/**", "node_modules/**", ".build/**"] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: {
      globals: {
        process: "readonly",
        console: "readonly",
        URL: "readonly",
        setTimeout: "readonly",
        clearTimeout: "readonly",
      },
    },
    rules: {
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
    },
  },
  {
    files: ["src/**/*.ts", "test/**/*.ts", "demo/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", { paths: [sqliteOutsideDb] }],
    },
  },
  {
    files: ["src/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { paths: [sqliteOutsideDb, ...networkModules, ...fsModules] },
      ],
      "no-restricted-globals": [
        "error",
        {
          name: "fetch",
          message: "The plugin server opens no network connections (NFR-2.1).",
        },
      ],
    },
  },
  {
    files: ["src/files.ts", "src/log.ts", "src/lifecycle.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { paths: [sqliteOutsideDb, ...networkModules] },
      ],
    },
  },
  {
    files: ["src/db.ts"],
    rules: {
      "no-restricted-imports": ["error", { paths: networkModules }],
    },
  },
);
