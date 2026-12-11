// Runs the bundled main.js the way Modelith does: as a classic script in a worker, talking only through messages.
// A fake `self` stands in for the worker. `npm test` builds main.js first.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { runInNewContext } from "node:vm";

const manifest = JSON.parse(readFileSync(new URL("../modelith-plugin.json", import.meta.url), "utf8"));
const code = readFileSync(new URL(`../${manifest.main}`, import.meta.url), "utf8");
const exporter = manifest.contributes.exporters[0];

/** Starts main.js with a fake worker scope. Returns a function that sends a host message and returns the replies. */
function startPlugin() {
  const listeners = [];
  let replies = [];
  const self = {
    postMessage: (message) => replies.push(structuredClone(message)),
    addEventListener: (type, listener) => type === "message" && listeners.push(listener),
    removeEventListener: () => {},
  };
  runInNewContext(code, { self, TextEncoder, btoa });
  return (message) => {
    replies = [];
    for (const listener of listeners) listener({ data: structuredClone(message) });
    return replies;
  };
}

const at = (line) => ({ start: { line, character: 4 }, end: { line, character: 5 } });
const model = {
  elements: [
    { key: "Heater", name: "Heater", kind: "part def", ports: [], range: at(3) },
    {
      key: "Open",
      name: "Open",
      kind: "occurrence def",
      ports: [],
      supertypes: ["FMEA::FailureMode"],
      attributes: [
        { name: "effect", value: '"湯が沸かない"' },
        { name: "severityRating", value: "6" },
        { name: "occurrenceRating", value: "3" },
        { name: "detectionRating", value: "4" },
      ],
      range: at(6),
    },
  ],
  relations: [{ id: "r", kind: "dependency", from: "Open", to: "Heater", metadata: "failureOf" }],
};
const activate = (settings) => ({ type: "activate", apiVersion: manifest.apiVersion, pluginId: manifest.id, ...(settings && { settings }) });
const csvOf = (reply) => Buffer.from(reply.base64, "base64").toString("utf8");

describe("main.js", () => {
  test("answers activate with ready", () => {
    assert.deepEqual(startPlugin()(activate()), [{ type: "ready" }]);
  });

  test("warns about each setting it ignores, then answers ready", () => {
    const replies = startPlugin()(activate({ method: "x" }));
    assert.deepEqual(replies.map((r) => r.type), ["notify", "ready"]);
    assert.equal(replies[0].level, "warning");
  });

  test("answers didChange with the problems for that version", () => {
    // Arrange
    const send = startPlugin();
    send(activate());
    const broken = { elements: [{ ...model.elements[1], attributes: [] }], relations: [] };
    // Act
    const [reply] = send({ type: "didChange", version: 7, text: "", model: broken });
    // Assert
    assert.equal(reply.type, "diagnostics");
    assert.equal(reply.version, 7);
    assert.deepEqual(reply.items.map((d) => d.code), ["fmea-rating-missing", "fmea-rating-missing", "fmea-rating-missing", "fmea-no-item"]);
  });

  test("exports the table of the last model with the method of the settings", () => {
    // Arrange
    const send = startPlugin();
    send(activate({ method: "severity", headers: { rating: "S" } }));
    send({ type: "didChange", version: 1, text: "", model });
    // Act
    const [reply] = send({ type: "export", requestId: 4, exporter: exporter.id });
    // Assert
    assert.equal(reply.type, "exported");
    assert.equal(reply.requestId, 4);
    assert.equal(reply.fileName.endsWith(exporter.extension), true);
    assert.equal(reply.mediaType, "text/csv");
    assert.equal(csvOf(reply), "﻿故障モード,対象,影響,原因,重大度,発生度,検出度,S,対策\r\nOpen,Heater,湯が沸かない,,6,3,4,6,\r\n");
  });

  test("a change without the model (no model:read permission) gives no problems and an empty table", () => {
    // Arrange
    const send = startPlugin();
    send({ type: "didChange", version: 1, text: "", model });
    // Act
    const [diagnostics] = send({ type: "didChange", version: 2, text: "" });
    const [exported] = send({ type: "export", requestId: 2, exporter: exporter.id });
    // Assert
    assert.deepEqual(diagnostics.items, []);
    assert.equal(csvOf(exported).split("\r\n").length, 2);
  });

  test("refuses an exporter it does not have", () => {
    const [reply] = startPlugin()({ type: "export", requestId: 3, exporter: "nope" });
    assert.deepEqual([reply.type, reply.requestId], ["failed", 3]);
  });
});
