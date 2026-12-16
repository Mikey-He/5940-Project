// Builds the committed bundle server/dist/index.js (U1-MAINT-4, U1-COMP-3; nfr-design-patterns.md
// section 7). Fixed options only: nothing here reads the environment or the time, so the same
// sources and lock file give the same file on every operating system. The metafile goes to
// server/.build/meta.json (ignored by git) for scripts/check-deps.mjs.
//
// `--demo` (npm run build:demo; U6 tech-stack-decisions.md section 1) builds the demo programs
// instead: one ESM file per entry point in server/.build/demo/ (ignored by git), never bundled
// into dist/index.js, with its metafile in server/.build/demo-meta.json.
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const serverDir = fileURLToPath(new URL("..", import.meta.url));

/**
 * Demo entry points. Each is added in the U6 Code Generation step that writes it:
 * demo/resumes.ts (step 6), demo/serve.ts (step 12), demo/save.ts (step 13), demo/score.ts (step 16).
 */
const DEMO_ENTRIES = [
  "demo/resumes.ts",
  "demo/serve.ts",
  "demo/save.ts",
  "demo/score.ts",
  "demo/writeKey.ts",
];

function writeMeta(name, metafile) {
  mkdirSync(new URL("../.build/", import.meta.url), { recursive: true });
  writeFileSync(
    new URL(`../.build/${name}`, import.meta.url),
    `${JSON.stringify(metafile, null, 2)}\n`,
  );
}

if (process.argv.includes("--demo")) {
  const demo = await build({
    absWorkingDir: serverDir,
    entryPoints: DEMO_ENTRIES,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22.13",
    outdir: ".build/demo",
    packages: "external",
    minify: false,
    sourcemap: false,
    charset: "utf8",
    metafile: true,
    logLevel: "warning",
  });
  writeMeta("demo-meta.json", demo.metafile);
  process.exit(0);
}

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

writeMeta("meta.json", result.metafile);
