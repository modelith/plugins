# FMEA

モデルに書いた故障モードを、FMEA の表（CSV）に書き出す。評点の書き漏れと範囲外の値を、問題一覧に出す。
TypeScript のプラグイン（`runtime: browser`）で、解析したモデルを読む権限（`model:read`）だけを使う。外部とは通信しない。

書き方と考え方は、本体の [ADR-0031](https://github.com/modelith/modelith/blob/dev/docs/adr/0031-fmea-plugin.md)。今は設計の FMEA（dFMEA）の表の書き出しまで。表のビューで見て直すのは、後の版で入れる。

> [!NOTE]
> 型と属性の値と依存の印は、プラグインに渡すモデルに、次の版の Modelith から入る。それより前の Modelith では、表は見出しだけになり、問題も出ない。

## 使い方

1. [`FMEA.sysml`](FMEA.sysml) を、プロジェクトのフォルダに写す（ライブラリ。故障モードの型と、2 つの印を持つ）。
2. 故障モードを `occurrence def … :> FMEA::FailureMode` で書き、評点を属性に書く。
3. 故障する設計の要素へ `#failureOf dependency` で結ぶ。対策は、要素を置いて `#controls dependency` で故障モードに結ぶ。
4. **プラグイン → プラグインでエクスポート → FMEA の表（CSV）** で書き出す。

```sysml
package Kettle {
    private import FMEA::*;

    part def Heater;

    occurrence def HeaterOpenCircuit :> FailureMode {
        doc /* 発熱体が断線する */
        attribute :>> effect = "湯が沸かない";
        attribute :>> cause = "発熱線の疲労";
        attribute :>> severityRating = 6;
        attribute :>> occurrenceRating = 3;
        attribute :>> detectionRating = 4;
    }
    #failureOf dependency from HeaterOpenCircuit to Heater;

    action def HeaterInspection;
    #controls dependency from HeaterInspection to HeaterOpenCircuit;
}
```

書き出す表（設定が無いとき）：

| 故障モード | 対象 | 影響 | 原因 | 重大度 | 発生度 | 検出度 | 評価 | 対策 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| HeaterOpenCircuit | Heater | 湯が沸かない | 発熱線の疲労 | 6 | 3 | 4 | 72 | HeaterInspection |

- 故障モードは、`FailureMode` を直接特殊化した定義だけ。故障モードをさらに特殊化した定義は、まだ数えない。
- 評点は、書いたとおりの値を表に出す。式（`2 * x`）は計算しない。
- CSV は UTF-8（BOM 付き）で、Excel でそのまま開ける。

## 問題一覧に出すもの

| コード | 重大度 | 知らせること |
| --- | --- | --- |
| `fmea-rating-missing` | 警告 | 重大度・発生度・検出度のどれかが書かれていない |
| `fmea-rating-out-of-range` | 警告 | 評点が、範囲（既定は 1〜10）の整数でない |
| `fmea-no-item` | 情報 | 故障モードが、どの要素の故障かを `#failureOf` で結んでいない |

## 設定

プロジェクトの `modelith.json` の `plugins["org.modelith-studio.fmea"].settings` に書く。書かなければ既定のまま。
使えない値は無視し、そのことを通知で知らせる。

```json
{
  "plugins": {
    "org.modelith-studio.fmea": {
      "version": "0.1.0",
      "settings": {
        "method": "actionPriority",
        "ratingRange": [1, 10],
        "actionPriority": [
          { "severity": [9, 10], "occurrence": [4, 10], "detection": [1, 10], "priority": "H" },
          { "severity": [1, 10], "occurrence": [1, 10], "detection": [1, 10], "priority": "L" }
        ],
        "headers": { "rating": "AP" }
      }
    }
  }
}
```

| 項目 | 既定 | 意味 |
| --- | --- | --- |
| `method` | `"rpn"` | 評価の列の出し方。`rpn`（重大度 × 発生度 × 検出度）・`severity`（重大度だけ）・`actionPriority`（下の判定表） |
| `ratingRange` | `[1, 10]` | 評点の最小と最大 |
| `actionPriority` | なし | 対策優先度（AP）の判定表。上から順に見て、3 つの評点がすべて範囲に入る最初の行の `priority` を出す。公表されている判定表は著作物なので同梱しない。使う表を自分で書く |
| `headers` | 日本語の見出し | 列の見出し。`failureMode`・`item`・`effect`・`cause`・`severity`・`occurrence`・`detection`・`rating`・`controls` のうち、変えたいものだけを書く |

評価の列は、要る評点が無いか範囲外のとき、または判定表に合う行が無いときは空になる。
