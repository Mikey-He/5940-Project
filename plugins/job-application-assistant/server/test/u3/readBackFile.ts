// Where the read-back script lives (skills/fill-application/read-back.js), for the static test and
// the skill's identity test.
import { fileURLToPath } from "node:url";

export const READ_BACK_PATH = fileURLToPath(
  new URL("../../../skills/fill-application/read-back.js", import.meta.url),
);
