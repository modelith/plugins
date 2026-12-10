import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { evaluate, failureModes, fmeaTable, isFailureMode, problems, rating, unquote, type Model } from "./fmea.ts";
import { failureMode, kettle, part } from "./fixture.ts";
import { DEFAULT_SETTINGS, type Settings } from "./settings.ts";

const ratings = (s: string, o: string, d: string) => ({ severityRating: s, occurrenceRating: o, detectionRating: d });
const only = (...elements: Model["elements"]): Model => ({ elements, relations: [] });

describe("isFailureMode", () => {
  test("a direct specialization of FailureMode, written with or without the package, is a failure mode", () => {
    assert.equal(isFailureMode(failureMode("A", 0, {}, "FMEA::FailureMode")), true);
    assert.equal(isFailureMode(failureMode("B", 0, {}, "FailureMode")), true);
  });

  test("other elements, and elements from a host that sends no supertypes, are not", () => {
    assert.equal(isFailureMode(failureMode("C", 0, {}, "MyFailureMode")), false);
    assert.equal(isFailureMode(part("Heater", 0)), false);
  });
});

describe("failureModes", () => {
  test("reads each failure mode with its items, effect, cause, ratings and controls, in text order", () => {
    // Act
    const rows = failureModes(kettle);
    // Assert
    assert.deepEqual(
      rows.map((r) => [r.element.name, r.items, r.effect, r.cause, r.ratings, r.controls]),
      [
        ["HeaterOpenCircuit", ["Heater"], "湯が沸かない", "発熱線の疲労", ["6", "3", "4"], []],
        ["ThermostatStuckOn", ["Thermostat"], "空だきになる", "接点の溶着", ["9", "2", "5"], ["ThermalFuseCheck"]],
      ],
    );
  });

  test("dependencies without the FMEA marks, and other relations, are not items or controls", () => {
    // Arrange
    const model: Model = {
      elements: [failureMode("F", 0, {}), part("P", 1)],
      relations: [
        { id: "a", kind: "dependency", from: "F", to: "P" },
        { id: "b", kind: "dependency", from: "F", to: "P", metadata: "trace" },
        { id: "c", kind: "satisfy", from: "P", to: "F" },
      ],
    };
    // Act
    const [row] = failureModes(model);
    // Assert
    assert.deepEqual([row?.items, row?.controls], [[], []]);
  });
});

describe("rating", () => {
  test("whole numbers at both ends of the range count", () => {
    assert.equal(rating("1", [1, 10]), 1);
    assert.equal(rating("10", [1, 10]), 10);
  });

  test("numbers just outside the range, decimals and expressions do not", () => {
    for (const text of ["0", "11", "6.5", "-1", "2 * x", "", undefined]) assert.equal(rating(text, [1, 10]), undefined, String(text));
  });
});

describe("evaluate", () => {
  const [heater] = failureModes(kettle);
  const settings = (patch: Partial<Settings>): Settings => ({ ...DEFAULT_SETTINGS, ...patch });

  test("RPN multiplies the three ratings, and severity shows severity alone", () => {
    assert.equal(evaluate(heater!, settings({ method: "rpn" })), "72");
    assert.equal(evaluate(heater!, settings({ method: "severity" })), "6");
  });

  test("action priority takes the first rule that matches all three ratings", () => {
    // Arrange
    const table = settings({
      method: "actionPriority",
      actionPriority: [
        { severity: [9, 10], occurrence: [1, 10], detection: [1, 10], priority: "H" },
        { severity: [5, 8], occurrence: [3, 10], detection: [4, 10], priority: "M" },
        { severity: [1, 10], occurrence: [1, 10], detection: [1, 10], priority: "L" },
      ],
    });
    // Act / Assert
    assert.equal(evaluate(heater!, table), "M");
  });

  test("the rating column is empty when a rating it needs is missing or out of range, or no rule matches", () => {
    const [row] = failureModes(only(failureMode("F", 0, { severityRating: "6", occurrenceRating: "11" })));
    assert.equal(evaluate(row!, settings({ method: "rpn" })), "");
    assert.equal(evaluate(row!, settings({ method: "severity" })), "6");
    assert.equal(evaluate(heater!, settings({ method: "actionPriority", actionPriority: [] })), "");
  });
});

describe("fmeaTable", () => {
  test("has a header row, then one row per failure mode", () => {
    assert.deepEqual(fmeaTable(kettle, DEFAULT_SETTINGS), [
      ["故障モード", "対象", "影響", "原因", "重大度", "発生度", "検出度", "評価", "対策"],
      ["HeaterOpenCircuit", "Heater", "湯が沸かない", "発熱線の疲労", "6", "3", "4", "72", ""],
      ["ThermostatStuckOn", "Thermostat", "空だきになる", "接点の溶着", "9", "2", "5", "90", "ThermalFuseCheck"],
    ]);
  });

  test("uses the headers of the settings, and shows ratings as written even when they are wrong", () => {
    // Arrange
    const settings = { ...DEFAULT_SETTINGS, headers: { ...DEFAULT_SETTINGS.headers, rating: "RPN" } };
    // Act
    const table = fmeaTable(only(failureMode("F", 0, ratings("6", "x", "4"))), settings);
    // Assert
    assert.deepEqual(table[0]?.[7], "RPN");
    assert.deepEqual(table[1], ["F", "", "", "", "6", "x", "4", "", ""]);
  });

  test("a model without failure modes gives just the header", () => {
    assert.equal(fmeaTable(only(part("P", 0)), DEFAULT_SETTINGS).length, 1);
  });
});

describe("problems", () => {
  test("a complete failure mode tied to an item has no problems", () => {
    assert.deepEqual(problems(kettle, DEFAULT_SETTINGS), []);
  });

  test("reports each missing rating, each wrong rating, and a missing item, at the failure mode", () => {
    // Arrange
    const model = only(failureMode("F", 7, { severityRating: "11", detectionRating: "0" }));
    // Act
    const found = problems(model, DEFAULT_SETTINGS);
    // Assert
    assert.deepEqual(
      found.map((d) => [d.code, d.severity, d.range.start.line]),
      [
        ["fmea-rating-out-of-range", "warning", 7],
        ["fmea-rating-missing", "warning", 7],
        ["fmea-rating-out-of-range", "warning", 7],
        ["fmea-no-item", "information", 7],
      ],
    );
    assert.equal(found[0]?.message, "故障モード「F」の重大度（severityRating）は 1〜10 の整数にしてください（今は「11」）");
    assert.equal(found[1]?.message, "故障モード「F」に発生度（occurrenceRating）がありません");
  });

  test("the rating range comes from the settings", () => {
    const model: Model = { ...kettle, elements: kettle.elements.filter((e) => e.key !== "ThermostatStuckOn") };
    assert.deepEqual(problems(model, { ...DEFAULT_SETTINGS, ratingRange: [1, 6] }), []);
    assert.equal(problems(kettle, { ...DEFAULT_SETTINGS, ratingRange: [1, 6] }).length, 1);
  });
});

describe("unquote", () => {
  test("turns a string literal into its text, with escapes", () => {
    assert.equal(unquote('"湯が沸かない"'), "湯が沸かない");
    assert.equal(unquote('"a \\"b\\" \\\\"'), 'a "b" \\');
    assert.equal(unquote('""'), "");
  });

  test("leaves other text as written", () => {
    assert.equal(unquote("speed * 2"), "speed * 2");
    assert.equal(unquote('"open'), '"open');
  });
});
