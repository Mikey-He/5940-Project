// Shared paths and readers for the fixture checks (U6 Code Generation step 11).
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fixturesDir } from "../../demo/paths.js";

export const FIXTURES = fixturesDir();
export const FORMS_DIR = join(FIXTURES, "forms");

export const readText = (rel: string): string =>
  readFileSync(join(FIXTURES, rel), "utf8");

/** Every file under fixtures/, as paths relative to it with forward slashes. */
export function fixtureFiles(dir: string = FIXTURES): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = join(dir, e.name);
    if (e.isDirectory()) return fixtureFiles(full);
    return [relative(FIXTURES, full).split("\\").join("/")];
  });
}
