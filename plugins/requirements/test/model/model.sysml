// テスト用の小さなモデル。各ルールについて、通る要素と通らない要素を 1 つずつ置く。
package Kettle {
    concern def Safety;
    concern def Price;

    requirement def BoilWater {
        frame concern safety : Safety;
    }
    requirement def BoilWithinThreeMinutes;
    requirement def StopWhenDry;

    #derivation dependency from BoilWithinThreeMinutes to BoilWater;

    part def Heater;
    satisfy BoilWithinThreeMinutes by Heater;

    verification def BoilTimeTest {
        objective { verify BoilWithinThreeMinutes; }
    }
    verification def ColorCheck;

    // 使用には当てない（型の BoilWater・BoilTimeTest の側で結び付いている）。
    requirement boil : BoilWater;
    verification boilTest : BoilTimeTest;
}
