/**
 * APEX PRIME — Position Monitor Service (Adapted from V13 PositionExitEngine)
 * CRITICAL SPEC REQUIREMENT: READ-ONLY MONITORING ONLY.
 * NEVER EXECUTES AUTOMATIC CLOSURES ON FILLED PAPER POSITIONS.
 */

import { PaperPosition, PressureScores, AggressorFlowState } from "./types.ts";

export interface PositionWarningAlert {
  type: "SL_TOUCHED" | "TP1_REACHED" | "TP2_REACHED" | "OPPOSITE_FLOW_ALERT" | "INFO";
  severity: "DANGER" | "SUCCESS" | "WARNING" | "INFO";
  title: string;
  message: string;
  timestamp: number;
}

export class PositionMonitorService {
  /**
   * Evaluates position state against current market price and order flow.
   * Returns warning alerts for the UI. NEVER returns an auto-close instruction.
   */
  public static checkWarnings(
    position: PaperPosition,
    currentPrice: number,
    scores: PressureScores,
    flowState: AggressorFlowState
  ): {
    updatedPosition: PaperPosition;
    newAlerts: PositionWarningAlert[];
  } {
    const alerts: PositionWarningAlert[] = [];
    const updated = { ...position, markPrice: currentPrice };
    const now = Date.now();
    const isLong = position.direction === "LONG";
    const plan = position.entryPlan;

    // 1. Check Stop Loss touch
    if (!position.slTouched && plan.stopLoss > 0) {
      const slCondition = isLong
        ? currentPrice <= plan.stopLoss
        : currentPrice >= plan.stopLoss;

      if (slCondition) {
        updated.slTouched = true;
        alerts.push({
          type: "SL_TOUCHED",
          severity: "DANGER",
          title: "STOP LOSS LEVEL REACHED",
          message: `Price touched SL ($${plan.stopLoss}). POSITION REMAINS OPEN — Manual Close required to realize trade.`,
          timestamp: now,
        });
      }
    }

    // 2. Check TP1 touch
    if (!position.tp1Touched && plan.takeProfit1 > 0) {
      const tp1Condition = isLong
        ? currentPrice >= plan.takeProfit1
        : currentPrice <= plan.takeProfit1;

      if (tp1Condition) {
        updated.tp1Touched = true;
        alerts.push({
          type: "TP1_REACHED",
          severity: "SUCCESS",
          title: "TAKE PROFIT 1 REACHED",
          message: `Target 1 ($${plan.takeProfit1}) touched. Position is in profit. Tap MANUAL CLOSE when ready to lock in gains.`,
          timestamp: now,
        });
      }
    }

    // 3. Check TP2 touch
    if (!position.tp2Touched && plan.takeProfit2 > 0) {
      const tp2Condition = isLong
        ? currentPrice >= plan.takeProfit2
        : currentPrice <= plan.takeProfit2;

      if (tp2Condition) {
        updated.tp2Touched = true;
        alerts.push({
          type: "TP2_REACHED",
          severity: "SUCCESS",
          title: "TAKE PROFIT 2 REACHED",
          message: `Target 2 ($${plan.takeProfit2}) reached! Full RR objective met. Tap MANUAL CLOSE to secure profit.`,
          timestamp: now,
        });
      }
    }

    // 4. Check Opposite Aggressive Flow Warning
    const w1m = flowState.windows["1m"];
    const oppositePressure = isLong
      ? scores.sellPressureScore >= 70 && scores.sellPressureScore - scores.buyPressureScore >= 20
      : scores.buyPressureScore >= 70 && scores.buyPressureScore - scores.sellPressureScore >= 20;

    if (oppositePressure && !position.oppositePressureWarning) {
      updated.oppositePressureWarning = true;
      alerts.push({
        type: "OPPOSITE_FLOW_ALERT",
        severity: "WARNING",
        title: "STRONG OPPOSITE PRESSURE DETECTED",
        message: `Aggressive opposing ${isLong ? "selling" : "buying"} pressure detected (Score: ${isLong ? scores.sellPressureScore : scores.buyPressureScore}). Monitor price closely.`,
        timestamp: now,
      });
    }

    return { updatedPosition: updated, newAlerts: alerts };
  }
}
