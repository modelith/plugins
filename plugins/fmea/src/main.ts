// Connects the plugin to Modelith. Only passes messages; the decisions live in fmea.ts and settings.ts.
// Message reference: https://github.com/modelith/modelith/blob/dev/docs/reference/script-plugins.md

import { connectToHost } from "modelith-plugin-sdk";
import { csvText, utf8Base64WithBom } from "./csv.ts";
import { asModel, fmeaTable, problems, type Model } from "./fmea.ts";
import { DEFAULT_SETTINGS, readSettings, type Settings } from "./settings.ts";

const host = connectToHost(self);
let model: Model = asModel(undefined);
let settings: Settings = DEFAULT_SETTINGS;

host.onMessage((message) => {
  switch (message.type) {
    case "activate": {
      const read = readSettings(message.settings);
      settings = read.settings;
      for (const text of read.ignored) host.send({ type: "notify", level: "warning", message: `FMEA の設定：${text}` });
      host.send({ type: "ready" });
      break;
    }
    case "didChange":
      // `model` comes only with the "model:read" permission.
      model = asModel(message.model);
      host.send({ type: "diagnostics", version: message.version, items: problems(model, settings) });
      break;
    case "export":
      if (message.exporter === "fmea-csv") {
        const base64 = utf8Base64WithBom(csvText(fmeaTable(model, settings)));
        host.send({ type: "exported", requestId: message.requestId, fileName: "fmea.csv", mediaType: "text/csv", base64 });
      } else {
        host.send({ type: "failed", requestId: message.requestId, message: `Unknown exporter "${message.exporter}"` });
      }
      break;
    default:
      break;
  }
});
