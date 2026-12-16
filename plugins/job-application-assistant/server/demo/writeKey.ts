// `npm run demo:key`: writes fixtures/answer-key.json from the applicants and the form catalog
// (BR-KEY; fixtures/README.md "Changing a fixture"). The fixture check BR-CHK-3 fails while the
// committed key differs from this derivation.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { isEntry } from "./cli.js";
import { readApplicants, readCatalog } from "./fixtures.js";
import { deriveKey } from "./key.js";
import { fixturesDir } from "./paths.js";

export function main(
  argv: readonly string[],
  fixtures: string = fixturesDir(),
): number {
  if (argv.length > 0) {
    console.error("Usage: npm run demo:key");
    return 1;
  }
  try {
    const key = deriveKey(readApplicants(fixtures), readCatalog(fixtures));
    writeFileSync(
      join(fixtures, "answer-key.json"),
      `${JSON.stringify(key, null, 2)}\n`,
    );
    console.log(
      `Wrote fixtures/answer-key.json (${key.decisions.length} decisions).`,
    );
    return 0;
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    return 1;
  }
}

if (isEntry("writeKey")) process.exitCode = main(process.argv.slice(2));
