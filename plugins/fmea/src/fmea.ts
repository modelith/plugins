// The FMEA decisions: which elements are failure modes, what each row of the table holds, and which ratings are wrong.
// Pure functions of the model and the settings; main.ts only passes messages.

import type { Diagnostic, ModelElement, ModelRelation, ModelSnapshot } from "modelith-plugin-sdk";
import type { PriorityRule, Settings } from "./settings.ts";

// modelith-plugin-sdk 0.2.0 does not have these fields yet (they come in the next release, ADR-0031).
// Older hosts do not send them, so every one may be missing.
type Element = ModelElement & { supertypes?: string[]; attributes?: { name: string; value: string }[] };
type Relation = Omit<ModelRelation, "kind"> & { kind: string; metadata?: string };
/** The model as this plugin reads it. */
export interface Model {
  elements: Element[];
  relations: Relation[];
}

/** The three ratings, in table order, with the attribute names of the FMEA library. */
export const RATINGS = [
  { attribute: "severityRating", label: "重大度" },
  { attribute: "occurrenceRating", label: "発生度" },
  { attribute: "detectionRating", label: "検出度" },
] as const;

/** One failure mode: one row of the table. */
export interface FailureModeRow {
  element: Element;
  /** Names of the design elements it is a failure of (`#failureOf dependency`). */
  items: string[];
  effect: string;
  cause: string;
  /** The ratings as written, in RATINGS order; undefined when not written. */
  ratings: (string | undefined)[];
  /** Names of the controls (`#controls dependency`). */
  controls: string[];
}

/**
 * Reads the snapshot that Modelith sent as this plugin's model.
 *
 * @example
 * asModel(undefined) // → { elements: [], relations: [] }
 */
export function asModel(snapshot: ModelSnapshot | undefined): Model {
  return (snapshot as Model | undefined) ?? { elements: [], relations: [] };
}

/**
 * Tells whether an element is a failure mode: it specializes `FMEA::FailureMode` directly
 * (written as `FMEA::FailureMode`, or `FailureMode` after an import).
 *
 * @example
 * isFailureMode({ …, supertypes: ["FMEA::FailureMode"] }) // → true
 * isFailureMode({ …, supertypes: ["Heater"] })            // → false
 */
export function isFailureMode(element: Element): boolean {
  return (element.supertypes ?? []).some((name) => name === "FailureMode" || name.endsWith("::FailureMode"));
}

/**
 * Lists the failure modes of the model, in text order, with what the table shows for each.
 *
 * @example
 * failureModes(<HeaterOpenCircuit :> FMEA::FailureMode, #failureOf to Heater>)
 * // → [{ element: HeaterOpenCircuit, items: ["Heater"], effect: "湯が沸かない", …, controls: [] }]
 */
export function failureModes(model: Model): FailureModeRow[] {
  const nameOf = new Map(model.elements.map((e) => [e.key, e.name]));
  const marked = (metadata: string) => model.relations.filter((r) => r.kind === "dependency" && r.metadata === metadata);
  const failureOf = marked("failureOf");
  const controls = marked("controls");
  return model.elements.filter(isFailureMode).map((element) => {
    const value = (name: string) => element.attributes?.find((a) => a.name === name)?.value;
    return {
      element,
      items: failureOf.filter((r) => r.from === element.key).map((r) => nameOf.get(r.to) ?? r.to),
      effect: unquote(value("effect") ?? ""),
      cause: unquote(value("cause") ?? ""),
      ratings: RATINGS.map((r) => value(r.attribute)),
      controls: controls.filter((r) => r.to === element.key).map((r) => nameOf.get(r.from) ?? r.from),
    };
  });
}

/**
 * Reads a rating as written. Only a whole number within the range counts.
 *
 * @example
 * rating("6", [1, 10])  // → 6
 * rating("11", [1, 10]) // → undefined
 * rating("2 * x", [1, 10]) // → undefined
 */
export function rating(text: string | undefined, range: readonly [number, number]): number | undefined {
  if (text === undefined || !/^\d+$/.test(text.trim())) return undefined;
  const n = Number(text.trim());
  return n >= range[0] && n <= range[1] ? n : undefined;
}

/**
 * Rates one failure mode with the method of the settings.
 *
 * @returns the text of the rating column; empty when a rating it needs is missing or out of range, or no rule matches
 * @example
 * evaluate(<S=6 O=3 D=4>, { method: "rpn", … })      // → "72"
 * evaluate(<S=6 O=3 D=4>, { method: "severity", … }) // → "6"
 */
export function evaluate(row: FailureModeRow, settings: Settings): string {
  const [s, o, d] = row.ratings.map((r) => rating(r, settings.ratingRange));
  switch (settings.method) {
    case "severity":
      return s === undefined ? "" : String(s);
    case "rpn":
      return s === undefined || o === undefined || d === undefined ? "" : String(s * o * d);
    case "actionPriority": {
      if (s === undefined || o === undefined || d === undefined) return "";
      const within = (n: number, [min, max]: readonly [number, number]) => n >= min && n <= max;
      const rule = settings.actionPriority.find(
        (r: PriorityRule) => within(s, r.severity) && within(o, r.occurrence) && within(d, r.detection),
      );
      return rule?.priority ?? "";
    }
  }
}

/**
 * Makes the table: a header row, then one row per failure mode.
 *
 * @example
 * fmeaTable(<one failure mode>, DEFAULT_SETTINGS)
 * // → [["故障モード", "対象", …], ["HeaterOpenCircuit", "Heater", "湯が沸かない", "発熱線の疲労", "6", "3", "4", "72", ""]]
 */
export function fmeaTable(model: Model, settings: Settings): string[][] {
  const h = settings.headers;
  const header = [h.failureMode, h.item, h.effect, h.cause, h.severity, h.occurrence, h.detection, h.rating, h.controls];
  const rows = failureModes(model).map((row) => [
    row.element.name,
    row.items.join("; "),
    row.effect,
    row.cause,
    ...row.ratings.map((r) => r ?? ""),
    evaluate(row, settings),
    row.controls.join("; "),
  ]);
  return [header, ...rows];
}

/**
 * Finds the problems to show in the problems list: missing ratings, ratings that are not whole numbers
 * within the range, and failure modes not tied to any design element.
 *
 * @example
 * problems(<HeaterOpenCircuit without severityRating>, DEFAULT_SETTINGS)
 * // → [{ severity: "warning", code: "fmea-rating-missing", message: "故障モード「HeaterOpenCircuit」に重大度（severityRating）がありません", … }]
 */
export function problems(model: Model, settings: Settings): Diagnostic[] {
  const [min, max] = settings.ratingRange;
  return failureModes(model).flatMap((row) => {
    const { name, range } = row.element;
    const found: Diagnostic[] = [];
    RATINGS.forEach(({ attribute, label }, i) => {
      const text = row.ratings[i];
      if (text === undefined) {
        found.push({ range, severity: "warning", code: "fmea-rating-missing", message: `故障モード「${name}」に${label}（${attribute}）がありません` });
      } else if (rating(text, settings.ratingRange) === undefined) {
        found.push({
          range,
          severity: "warning",
          code: "fmea-rating-out-of-range",
          message: `故障モード「${name}」の${label}（${attribute}）は ${min}〜${max} の整数にしてください（今は「${text}」）`,
        });
      }
    });
    if (row.items.length === 0) {
      found.push({
        range,
        severity: "information",
        code: "fmea-no-item",
        message: `故障モード「${name}」が、どの要素の故障かを結んでいません（#failureOf dependency from ${name} to …;）`,
      });
    }
    return found;
  });
}

/**
 * Turns a string literal as written into its text. Other text is returned as written.
 *
 * @example
 * unquote('"湯が沸かない"')   // → "湯が沸かない"
 * unquote('"a \\"b\\""')     // → 'a "b"'
 * unquote("speed * 2")        // → "speed * 2"
 */
export function unquote(text: string): string {
  const match = /^"((?:[^"\\]|\\.)*)"$/s.exec(text.trim());
  return match ? (match[1] ?? "").replace(/\\(.)/gs, "$1") : text;
}
