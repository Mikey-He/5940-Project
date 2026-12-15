// Builds the committed bundle server/dist/index.js (U1-MAINT-4, U1-COMP-3; nfr-design-patterns.md
// section 7). Fixed options only: nothing here reads the environment or the time, so the same
// sources and lock file give the same file on every operating system. The metafile goes to
// server/.build/meta.json (ignored by git) for scripts/check-deps.mjs.
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const serverDir = fileURLToPath(new URL("..", import.meta.url));

const result = await build({
  absWorkingDir: serverDir,
  entryPoints: ["src/index.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22.13",
  outfile: "dist/index.js",
  minify: false,
  sourcemap: false,
  legalComments: "eof",
  charset: "utf8",
  metafile: true,
  logLevel: "warning",
});

mkdirSync(new URL("../.build/", import.meta.url), { recursive: true });
writeFileSync(
  new URL("../.build/meta.json", import.meta.url),
  `${JSON.stringify(result.metafile, null, 2)}\n`,
);
