import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { DEFAULT_SETTINGS, readSettings } from "./settings.ts";

describe("readSettings", () => {
  test("no settings gives the defaults: RPN, ratings 1 to 10, Japanese headers", () => {
    assert.deepEqual(readSettings(undefined), { settings: DEFAULT_SETTINGS, ignored: [] });
    assert.deepEqual(readSettings(null), { settings: DEFAULT_SETTINGS, ignored: [] });
  });

  test("reads every setting that is written correctly", () => {
    // Arrange
    const raw = {
      method: "actionPriority",
      ratingRange: [1, 5],
      actionPriority: [{ severity: [4, 5], occurrence: [1, 5], detection: [1, 5], priority: "H" }],
      headers: { failureMode: "Failure mode", rating: "AP" },
    };
    // Act
    const { settings, ignored } = readSettings(raw);
    // Assert
    assert.deepEqual(ignored, []);
    assert.equal(settings.method, "actionPriority");
    assert.deepEqual(settings.ratingRange, [1, 5]);
    assert.deepEqual(settings.actionPriority, raw.actionPriority);
    assert.equal(settings.headers.failureMode, "Failure mode");
    assert.equal(settings.headers.rating, "AP");
    assert.equal(settings.headers.cause, "原因");
  });

  test("ignores each wrong value with a message, and keeps the default for it", () => {
    // Arrange
    const raw = {
      method: "x",
      ratingRange: [10, 1],
      actionPriority: [{ severity: [1, 2], priority: "H" }],
      headers: { nope: "a", effect: 3 },
    };
    // Act
    const { settings, ignored } = readSettings(raw);
    // Assert
    assert.deepEqual(settings, DEFAULT_SETTINGS);
    assert.equal(ignored.length, 5);
    assert.match(ignored[0] ?? "", /今は「x」/);
  });

  test("a range of one value is allowed; a range that is not two integers is not", () => {
    assert.deepEqual(readSettings({ ratingRange: [3, 3] }).settings.ratingRange, [3, 3]);
    for (const range of [[1], [1, 2, 3], [1.5, 10], "1-10"]) assert.equal(readSettings({ ratingRange: range }).ignored.length, 1, String(range));
  });

  test("action priority without a table is kept, with a message that the column will be empty", () => {
    const { settings, ignored } = readSettings({ method: "actionPriority" });
    assert.equal(settings.method, "actionPriority");
    assert.equal(ignored.length, 1);
  });

  test("settings that are not an object are ignored as a whole", () => {
    for (const raw of [[], "rpn", 3]) assert.deepEqual(readSettings(raw).settings, DEFAULT_SETTINGS);
  });
});
