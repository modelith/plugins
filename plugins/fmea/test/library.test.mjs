// Reads the FMEA library and the example model with Modelith itself (modelith-cli), the way a project would hold them.
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { callTool } from "../../../tools/mcp.mjs";

const here = (path) => new URL(path, import.meta.url).pathname;

test("the library and a model written with it read without problems", async () => {
  // Arrange
  const project = mkdtempSync(join(tmpdir(), "modelith-fmea-"));
  try {
    cpSync(here("../FMEA.sysml"), join(project, "FMEA.sysml"));
    cpSync(here("model"), project, { recursive: true });
    writeFileSync(join(project, "modelith.json"), JSON.stringify({ name: "test" }));
    // Act
    const found = await callTool(project, "list_problems");
    // Assert
    assert.deepEqual(found, []);
  } finally {
    rmSync(project, { recursive: true, force: true });
  }
});
