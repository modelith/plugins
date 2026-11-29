// Runs `modelith-plugin validate` (from plugin-sdk) on every folder under plugins/.
// Exits with 1 when any plugin has an error.

import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../plugins/", import.meta.url).pathname;
const folders = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => join(root, d.name));
let failed = false;
for (const folder of folders) {
  const result = spawnSync("modelith-plugin", ["validate", folder], { stdio: "inherit" });
  failed ||= result.status !== 0;
}
process.exit(failed ? 1 : 0);
