// Lint gate (U1-MAINT-2) with the bans of nfr-design-patterns.md 5.4:
// no eval-like code, node:sqlite only in src/db.ts, no network modules or fetch in src/.
// U6 (NFR Requirements Q2 A, U6-REL-1): demo/ is under the node:sqlite ban too, so the scorer and
// the copy helper reach SQLite only through src/db.ts; the network ban stays on src/ only.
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
        { paths: [sqliteOutsideDb, ...networkModules] },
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
    files: ["src/db.ts"],
    rules: {
      "no-restricted-imports": ["error", { paths: networkModules }],
    },
  },
);
