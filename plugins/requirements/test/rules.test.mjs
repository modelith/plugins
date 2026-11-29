// Runs the rules on test/model with Modelith itself (modelith-cli), the same engine as the app and `modelith check`.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkWithPlugin } from "../../../tools/mcp.mjs";

const pluginDir = fileURLToPath(new URL("..", import.meta.url));
const { id } = JSON.parse(readFileSync(join(pluginDir, "modelith-plugin.json"), "utf8"));

describe("requirements rules on test/model", () => {
  let problems;

  before(async () => {
    problems = await checkWithPlugin(pluginDir, join(pluginDir, "test/model"));
  });

  test("the rules and the model load without errors", () => {
    // Modelith reports a broken rule file, and a model it cannot read, as its own problems.
    assert.deepEqual(problems.filter((p) => p.diagnostic.source !== id), []);
  });

  test("requirement-satisfied: a requirement that is neither satisfied nor derived is reported", () => {
    // BoilWithinThreeMinutes is satisfied, and BoilWater is derived into it.
    assert.deepEqual(found("requirement-satisfied"), [
      { line: 10, severity: "warning", message: "要求「StopWhenDry」を満たす要素も、展開した下位の要求もありません" },
    ]);
  });

  test("requirement-verified: a requirement that is neither verified nor derived is reported", () => {
    assert.deepEqual(found("requirement-verified"), [
      { line: 10, severity: "information", message: "要求「StopWhenDry」を確かめる検証も、展開した下位の要求もありません" },
    ]);
  });

  test("verification-has-requirement: a verification that verifies nothing is reported", () => {
    assert.deepEqual(found("verification-has-requirement"), [
      { line: 20, severity: "warning", message: "検証「ColorCheck」が確かめる要求がありません" },
    ]);
  });

  test("usages are not checked, because a rule cannot see that their type is satisfied or verifies", () => {
    assert.deepEqual(problems.filter((p) => /boil|boilTest/.test(p.diagnostic.message.replace(/BoilWater|BoilTimeTest|BoilWithinThreeMinutes/g, ""))), []);
  });

  test("concern-framed: a concern that nothing frames is reported", () => {
    assert.deepEqual(found("concern-framed"), [{ line: 4, severity: "information", message: "関心事「Price」を扱う要素がありません" }]);
  });

  /** The problems of one rule, as 1-based lines with severity and message. */
  function found(rule) {
    return problems
      .filter((p) => p.diagnostic.source === id && p.diagnostic.code === rule)
      .map(({ diagnostic }) => ({ line: diagnostic.range.start.line + 1, severity: diagnostic.severity, message: diagnostic.message }));
  }
});
