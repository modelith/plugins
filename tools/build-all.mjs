// Bundles every TypeScript plugin under plugins/ (a folder with src/main.ts) into its `main`, as one classic script.
// Modelith runs `main` in a worker as a classic script, so imports must be bundled in (see the script plugin reference).
// Exits with 1 when any build fails.

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../plugins/", import.meta.url).pathname;
const esbuild = new URL("../node_modules/.bin/esbuild", import.meta.url).pathname;
let failed = false;
for (const dir of readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory())) {
  const folder = join(root, dir.name);
  const entry = join(folder, "src", "main.ts");
  if (!existsSync(entry)) continue;
  const { main } = JSON.parse(readFileSync(join(folder, "modelith-plugin.json"), "utf8"));
  const result = spawnSync(esbuild, [entry, "--bundle", "--format=iife", "--target=es2022", `--outfile=${join(folder, main)}`, "--log-level=warning"], { stdio: "inherit" });
  failed ||= result.status !== 0;
}
process.exit(failed ? 1 : 0);
