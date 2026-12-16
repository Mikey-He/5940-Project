// Repository paths for the demo programs (U6). The programs run from server/demo/ under the test
// runner and from server/.build/demo/ after `npm run build:demo`, so the repository root is found
// by looking upward for the folder that holds both `fixtures/` and `plugins/`.
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** The repository root, found from this file's own location. */
export function repoRoot(
  from: string = fileURLToPath(import.meta.url),
): string {
  let dir = dirname(from);
  for (let i = 0; i < 10; i++) {
    if (existsSync(join(dir, "fixtures")) && existsSync(join(dir, "plugins")))
      return dir;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error(
    "The repository root (with fixtures/ and plugins/) was not found.",
  );
}

export function fixturesDir(root: string = repoRoot()): string {
  return join(root, "fixtures");
}
