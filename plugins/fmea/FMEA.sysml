// FMEA の書き方のライブラリ（org.modelith-studio.fmea）。プロジェクトのフォルダに写して使う。
// 評点の基準（1〜10 の意味）と評価の方式は、ここに書かず、modelith.json のプラグインの設定に書く。
package FMEA {
    private import ScalarValues::*;

    /* 故障モード → 故障する設計の要素（部品・ポート・機能など） */
    metadata def failureOf;
    /* 対策（予防・検出） → 故障モード */
    metadata def controls;

    /* 故障モード。1 つの故障モードが、FMEA の表の 1 行になる */
    occurrence def FailureMode {
        attribute effect : String;
        attribute cause : String;
        attribute severityRating : Natural;
        attribute occurrenceRating : Natural;
        attribute detectionRating : Natural;
    }
}
