# 要求のトレーサビリティ

要求・検証・関心事が、ほかの要素と結び付いているかをチェックする（チェックルールのプラグイン）。
画面と `modelith check`（CI）で同じ結果になる。

| ルール | 重大度 | 知らせること |
| --- | --- | --- |
| `requirement-satisfied` | 警告 | 要求（`requirement def`）に、満たす要素（`satisfy`）も、展開した下位の要求（`#derivation`）も無い |
| `requirement-verified` | 情報 | 要求に、確かめる検証（`verify`）も、展開した下位の要求も無い |
| `verification-has-requirement` | 警告 | 検証（`verification def`）が、確かめる要求を持たない |
| `concern-framed` | 情報 | 関心事（`concern def`）を扱う要素（`frame`）が無い |

上位の要求は、展開した下位の要求を通して満たし、確かめるものとして、知らせない。

定義だけに当て、使用（`requirement r : R;`）には当てない。ルールは型をたどれないので、型の側で満たしていても知らせてしまうため。

## 例

```sysml
package Kettle {
    requirement def BoilWater;
    requirement def BoilWithinThreeMinutes;
    #derivation dependency from BoilWithinThreeMinutes to BoilWater;

    part def Heater;
    satisfy BoilWithinThreeMinutes by Heater;

    verification def BoilTimeTest {
        objective { verify BoilWithinThreeMinutes; }
    }
}
```

このモデルでは、どのルールも何も知らせない。
