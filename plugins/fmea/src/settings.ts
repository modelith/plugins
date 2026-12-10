// Reads the plugin settings (`plugins["org.modelith-studio.fmea"].settings` in modelith.json).
// Anything it cannot use falls back to the default, with a message saying what was ignored.

/** How the table rates each failure mode. */
export type Method = "rpn" | "severity" | "actionPriority";

/** One row of the action priority table, written by the user (the published tables are copyrighted, so none ships). */
export interface PriorityRule {
  severity: readonly [number, number];
  occurrence: readonly [number, number];
  detection: readonly [number, number];
  priority: string;
}

/** The column headers of the exported table. */
export interface Headers {
  failureMode: string;
  item: string;
  effect: string;
  cause: string;
  severity: string;
  occurrence: string;
  detection: string;
  rating: string;
  controls: string;
}

export interface Settings {
  method: Method;
  /** The lowest and highest rating allowed. */
  ratingRange: readonly [number, number];
  /** Used when `method` is `actionPriority`. The first rule that matches gives the priority. */
  actionPriority: readonly PriorityRule[];
  headers: Headers;
}

export const DEFAULT_HEADERS: Headers = {
  failureMode: "故障モード",
  item: "対象",
  effect: "影響",
  cause: "原因",
  severity: "重大度",
  occurrence: "発生度",
  detection: "検出度",
  rating: "評価",
  controls: "対策",
};

export const DEFAULT_SETTINGS: Settings = {
  method: "rpn",
  ratingRange: [1, 10],
  actionPriority: [],
  headers: DEFAULT_HEADERS,
};

const METHODS: readonly Method[] = ["rpn", "severity", "actionPriority"];

/**
 * Reads the settings that Modelith sent with `activate`.
 *
 * @param raw - the `settings` value, or undefined when the project has none
 * @returns the settings to use, and one message for each value that was ignored
 * @example
 * readSettings(undefined)                  // → { settings: DEFAULT_SETTINGS, ignored: [] }
 * readSettings({ method: "severity" })     // → { settings: { …DEFAULT_SETTINGS, method: "severity" }, ignored: [] }
 * readSettings({ method: "x" }).ignored    // → ["method は rpn・severity・actionPriority のどれかにしてください（今は「x」）"]
 */
export function readSettings(raw: unknown): { settings: Settings; ignored: string[] } {
  const ignored: string[] = [];
  if (raw === undefined || raw === null) return { settings: DEFAULT_SETTINGS, ignored };
  if (!isRecord(raw)) return { settings: DEFAULT_SETTINGS, ignored: ["設定はオブジェクト（{ … }）で書いてください"] };

  let method = DEFAULT_SETTINGS.method;
  if (raw.method !== undefined) {
    if (METHODS.includes(raw.method as Method)) method = raw.method as Method;
    else ignored.push(`method は ${METHODS.join("・")} のどれかにしてください（今は「${String(raw.method)}」）`);
  }

  let ratingRange = DEFAULT_SETTINGS.ratingRange;
  if (raw.ratingRange !== undefined) {
    const range = pair(raw.ratingRange);
    if (range) ratingRange = range;
    else ignored.push("ratingRange は [最小, 最大] の整数の組にしてください（例：[1, 10]）");
  }

  const actionPriority: PriorityRule[] = [];
  if (raw.actionPriority !== undefined) {
    const rules = Array.isArray(raw.actionPriority) ? raw.actionPriority : [];
    if (!Array.isArray(raw.actionPriority)) ignored.push("actionPriority は表の行の並び（[ … ]）にしてください");
    rules.forEach((rule, i) => {
      const read = priorityRule(rule);
      if (read) actionPriority.push(read);
      else ignored.push(`actionPriority の ${i + 1} 行目は、severity・occurrence・detection（[最小, 最大]）と priority（文字列）で書いてください`);
    });
  }
  if (method === "actionPriority" && actionPriority.length === 0) {
    ignored.push("method が actionPriority のときは、actionPriority に判定表を書いてください（評価の列は空になります）");
  }

  const headers: Headers = { ...DEFAULT_HEADERS };
  if (raw.headers !== undefined) {
    if (!isRecord(raw.headers)) ignored.push("headers は列の名前の対応（{ … }）にしてください");
    else {
      for (const [name, value] of Object.entries(raw.headers)) {
        if (!(name in DEFAULT_HEADERS)) ignored.push(`headers の「${name}」という列はありません（${Object.keys(DEFAULT_HEADERS).join("・")}）`);
        else if (typeof value !== "string") ignored.push(`headers の「${name}」は文字列にしてください`);
        else headers[name as keyof Headers] = value;
      }
    }
  }

  return { settings: { method, ratingRange, actionPriority, headers }, ignored };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Reads `[min, max]` with integers and min ≤ max. */
function pair(value: unknown): readonly [number, number] | undefined {
  if (!Array.isArray(value) || value.length !== 2) return undefined;
  const [min, max] = value;
  return Number.isInteger(min) && Number.isInteger(max) && min <= max ? [min, max] : undefined;
}

function priorityRule(value: unknown): PriorityRule | undefined {
  if (!isRecord(value) || typeof value.priority !== "string") return undefined;
  const severity = pair(value.severity);
  const occurrence = pair(value.occurrence);
  const detection = pair(value.detection);
  return severity && occurrence && detection ? { severity, occurrence, detection, priority: value.priority } : undefined;
}
