package Kettle {
    private import FMEA::*;

    part def Heater;
    part def Thermostat;

    occurrence def HeaterOpenCircuit :> FailureMode {
        doc /* 発熱体が断線する */
        attribute :>> effect = "湯が沸かない";
        attribute :>> cause = "発熱線の疲労";
        attribute :>> severityRating = 6;
        attribute :>> occurrenceRating = 3;
        attribute :>> detectionRating = 4;
    }
    #failureOf dependency from HeaterOpenCircuit to Heater;

    occurrence def ThermostatStuckOn :> FMEA::FailureMode {
        attribute :>> effect = "空だきになる";
        attribute :>> cause = "接点の溶着";
        attribute :>> severityRating = 9;
        attribute :>> occurrenceRating = 2;
        attribute :>> detectionRating = 5;
    }
    #failureOf dependency from ThermostatStuckOn to Thermostat;

    action def ThermalFuseCheck;
    #controls dependency from ThermalFuseCheck to ThermostatStuckOn;
}
