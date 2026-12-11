// A model snapshot for the tests, in the shape that Modelith sends (test/model/kettle.sysml, shortened).
import type { Model } from "./fmea.ts";

const at = (line: number) => ({ start: { line, character: 4 }, end: { line, character: 5 } });

/** Builds a failure mode element; `attributes` are as written in the text. */
export function failureMode(key: string, line: number, attributes: Record<string, string>, supertype = "FMEA::FailureMode") {
  return {
    key,
    name: key,
    kind: "occurrence def",
    ports: [],
    supertypes: [supertype],
    attributes: Object.entries(attributes).map(([name, value]) => ({ name, value })),
    range: at(line),
  };
}

export const part = (key: string, line: number) => ({ key, name: key, kind: "part def", ports: [], range: at(line) });

export const kettle: Model = {
  elements: [
    part("Heater", 3),
    part("Thermostat", 4),
    failureMode("HeaterOpenCircuit", 6, {
      effect: '"湯が沸かない"',
      cause: '"発熱線の疲労"',
      severityRating: "6",
      occurrenceRating: "3",
      detectionRating: "4",
    }, "FailureMode"),
    failureMode("ThermostatStuckOn", 16, {
      effect: '"空だきになる"',
      cause: '"接点の溶着"',
      severityRating: "9",
      occurrenceRating: "2",
      detectionRating: "5",
    }),
    { key: "ThermalFuseCheck", name: "ThermalFuseCheck", kind: "action def", ports: [], range: at(25) },
  ],
  relations: [
    { id: "r1", kind: "dependency", from: "HeaterOpenCircuit", to: "Heater", metadata: "failureOf" },
    { id: "r2", kind: "dependency", from: "ThermostatStuckOn", to: "Thermostat", metadata: "failureOf" },
    { id: "r3", kind: "dependency", from: "ThermalFuseCheck", to: "ThermostatStuckOn", metadata: "controls" },
  ],
};
