// Builds the spike bundle with the same fixed esbuild options as the real plugin
// (nfr-design-patterns.md section 7), so the spike also proves the bundle-and-commit pattern.
import { build } from "esbuild";

await build({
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
  logLevel: "info",
});
