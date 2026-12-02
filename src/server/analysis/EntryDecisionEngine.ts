/**
 * APEX PRIME — Entry Decision Engine
 * Deterministic entry gates and BUY/SELL/WAIT/BLOCKED outcome
 */

import {
  EntryDecision,
  DeltaProduct,
  AggressorFlowState,
  OrderBookMetrics,
  OrderBookState,
  PriceReaction,
  PressureScores,
  FeedHealthReport,
  NewsGateStatus,
  EngineConfig,
  OHLCVBar,
  StructuralPlan,
} from "./types.ts";
import { calculateATR, roundToTickSize } from "./math.ts";

export class EntryDecisionEngine {
  public static evaluate(
    product: DeltaProduct,
    config: EngineConfig,
    flowState: AggressorFlowState,
    obMetrics: OrderBookMetrics,
    obState: OrderBookState,
    priceReaction: PriceReaction,
    scores: PressureScores,
    feedHealth: FeedHealthReport,
    newsGate: NewsGateStatus,
    bars: OHLCVBar[],
    currentPrice: number,
    hasActivePositionOrPendingOrder: boolean,
    systemStatusSafe: boolean = true
  ): EntryDecision {
    const failedGates: string[] = [];
    const reasons: string[] = [];
    const timestamp = Date.now();

    // 1. Dynamic Threshold Calculation (Section 3D)
    let threshold = 60;
    if (config.chaosModeEnabled) {
      threshold += config.chaosThresholdBonus || 8;
    }
    // Clamp threshold between 45 and 95
    threshold = Math.max(45, Math.min(95, threshold));

    // Gate 1: Selected product live and operational
    if (product.state !== "live") {
      failedGates.push(`Product state is '${product.state}' (must be 'live')`);
    }
    if (product.trading_status !== "operational") {
      failedGates.push(`Product trading status is '${product.trading_status}' (must be 'operational')`);
    }
    if (!product.isPaperSupported) {
      failedGates.push(product.unsupportedReason || "Product contract math not supported for paper execution");
    }

    // Gate 2: System / Exchange status
    if (!systemStatusSafe) {
      failedGates.push("Exchange system status indicates maintenance or degradation");
    }

    // Gate 3: Feed health must be LIVE_WS
    if (feedHealth.overall !== "LIVE_WS") {
      failedGates.push(`Feed state is '${feedHealth.overall}' (must be verified 'LIVE_WS')`);
    }
    if (!feedHealth.wsAckReceived) {
      failedGates.push("WebSocket subscription acknowledgment has not been verified");
    }

    // Gate 4: Order book sequence and checksum
    if (!obState.isSequenceValid) {
      failedGates.push("Order book sequence is invalid or desynchronized");
    }
    if (!obState.isChecksumValid) {
      failedGates.push("Order book checksum validation failed");
    }

    // Gate 5: Data quality score >= 55
    if (scores.dataQualityScore < (config.minDataQualityScore || 55)) {
      failedGates.push(
        `Data Quality Score (${scores.dataQualityScore}/100) below minimum required (${config.minDataQualityScore || 55})`
      );
    }

    // Gate 6: Configured lot quantity limits
    if (config.manualLotSize < product.minimum_order_size) {
      failedGates.push(
        `Configured lot size (${config.manualLotSize}) below product minimum (${product.minimum_order_size})`
      );
    }
    if (product.position_size_limit && config.manualLotSize > product.position_size_limit) {
      failedGates.push(
        `Configured lot size (${config.manualLotSize}) exceeds product limit (${product.position_size_limit})`
      );
    }

    // Gate 7: News gate
    if (newsGate.state === "BLOCKED") {
      failedGates.push(`News gate is BLOCKED: ${newsGate.reason}`);
    }

    // Gate 8: Candle series warm-up >= 30 bars
    if (bars.length < 30) {
      failedGates.push(`Candle series warm-up incomplete (${bars.length}/30 bars received)`);
    }

    // Gate 9: Risk limits - no conflicting active position or pending order
    if (hasActivePositionOrPendingOrder) {
      failedGates.push("Active position or pending paper order already open for this product");
    }

    // Gate 10: Spread within configured limit
    const maxSpreadBps = config.maxSpreadBps || 15;
    if (obMetrics.spreadBps > maxSpreadBps) {
      failedGates.push(
        `Spread (${obMetrics.spreadBps.toFixed(2)} bps) exceeds threshold (${maxSpreadBps} bps)`
      );
    }

    // Gate 11: Top-10 resting depth >= $250
    const minDepth = config.minRestingDepthUSD || 250;
    if (obMetrics.top10BidDepth < minDepth || obMetrics.top10AskDepth < minDepth) {
      failedGates.push(
        `Top-10 book depth (Bid: $${obMetrics.top10BidDepth.toFixed(0)}, Ask: $${obMetrics.top10AskDepth.toFixed(0)}) below $${minDepth}`
      );
    }

    // Gate 12: Minimum classified activity (Section 3D)
    const w1m = flowState.windows["1m"];
    const w15s = flowState.windows["15s"];
    const w5m = flowState.windows["5m"];

    if (w1m.classifiedTradeCount < 3) {
      failedGates.push(`1m window has only ${w1m.classifiedTradeCount} classified trades (minimum 3 required)`);
    }
    if (w15s.classifiedTradeCount < 1) {
      failedGates.push(`15s window has no classified trades (minimum 1 required)`);
    }

    // If any safety/data gate failed, decision is BLOCKED or WAIT
    if (failedGates.length > 0) {
      return {
        decision: failedGates.some((g) => g.includes("Product") || g.includes("invalid") || g.includes("BLOCKED"))
          ? "BLOCKED"
          : "WAIT",
        reasons: failedGates,
        failedGates,
        threshold,
        scores,
        timestamp,
        symbol: product.symbol,
        configuredLotSize: config.manualLotSize,
      };
    }

    // Now evaluate Directional Persistent-Flow Conditions
    const scoreDiff = Math.abs(scores.buyPressureScore - scores.sellPressureScore);

    // BUY / LONG Conditions (Section 3D)
    const buyConditionsPass =
      config.longEnabled &&
      w15s.deltaRatio >= 0.10 &&
      w1m.deltaRatio >= 0.12 &&
      (w5m.classifiedTradeCount < 3 || w5m.deltaRatio >= -0.05) &&
      w1m.cvdChange > 0 &&
      w1m.cvdSlope > 0 &&
      obMetrics.depthWeightedImbalance >= -0.05 &&
      priceReaction.confirmation === "BULLISH" &&
      scores.buyPressureScore >= threshold &&
      scores.buyPressureScore - scores.sellPressureScore >= 12;

    if (buyConditionsPass) {
      const plan = this.buildStructuralPlan("LONG", currentPrice, bars, product);
      reasons.push(
        `Buy pressure score (${scores.buyPressureScore}) exceeds threshold (${threshold}) by +${scores.buyPressureScore - threshold} pts`,
        `Buy score exceeds sell score by ${scores.buyPressureScore - scores.sellPressureScore} pts (>= 12 required)`,
        `15s delta ratio (${w15s.deltaRatio.toFixed(2)}) & 1m delta ratio (${w1m.deltaRatio.toFixed(2)}) confirm persistent aggressive buying`,
        `1m CVD change > 0 and slope (${w1m.cvdSlope.toFixed(2)}) positive`,
        `Bullish price reaction confirmed`
      );

      return {
        decision: "BUY",
        reasons,
        failedGates: [],
        threshold,
        scores,
        timestamp,
        symbol: product.symbol,
        configuredLotSize: config.manualLotSize,
        suggestedPlan: plan,
      };
    }

    // SELL / SHORT Conditions (Section 3D)
    const sellConditionsPass =
      config.shortEnabled &&
      w15s.deltaRatio <= -0.10 &&
      w1m.deltaRatio <= -0.12 &&
      (w5m.classifiedTradeCount < 3 || w5m.deltaRatio <= 0.05) &&
      w1m.cvdChange < 0 &&
      w1m.cvdSlope < 0 &&
      obMetrics.depthWeightedImbalance <= 0.05 &&
      priceReaction.confirmation === "BEARISH" &&
      scores.sellPressureScore >= threshold &&
      scores.sellPressureScore - scores.buyPressureScore >= 12;

    if (sellConditionsPass) {
      const plan = this.buildStructuralPlan("SHORT", currentPrice, bars, product);
      reasons.push(
        `Sell pressure score (${scores.sellPressureScore}) exceeds threshold (${threshold}) by +${scores.sellPressureScore - threshold} pts`,
        `Sell score exceeds buy score by ${scores.sellPressureScore - scores.buyPressureScore} pts (>= 12 required)`,
        `15s delta ratio (${w15s.deltaRatio.toFixed(2)}) & 1m delta ratio (${w1m.deltaRatio.toFixed(2)}) confirm persistent aggressive selling`,
        `1m CVD change < 0 and slope (${w1m.cvdSlope.toFixed(2)}) negative`,
        `Bearish price reaction confirmed`
      );

      return {
        decision: "SELL",
        reasons,
        failedGates: [],
        threshold,
        scores,
        timestamp,
        symbol: product.symbol,
        configuredLotSize: config.manualLotSize,
        suggestedPlan: plan,
      };
    }

    // No directional setup triggered -> Return WAIT with informative reasons
    const directionalNotes: string[] = [];
    if (scores.buyPressureScore > scores.sellPressureScore) {
      if (scores.buyPressureScore < threshold) {
        directionalNotes.push(`Buy score (${scores.buyPressureScore}) below threshold (${threshold})`);
      }
      if (scores.buyPressureScore - scores.sellPressureScore < 12) {
        directionalNotes.push(
          `Score margin (+${scores.buyPressureScore - scores.sellPressureScore}) below 12 pts required`
        );
      }
      if (priceReaction.confirmation !== "BULLISH") {
        directionalNotes.push(`Price confirmation is ${priceReaction.confirmation} (BULLISH required)`);
      }
      if (w1m.deltaRatio < 0.12) {
        directionalNotes.push(`1m delta ratio (${w1m.deltaRatio.toFixed(2)}) below +0.12`);
      }
    } else {
      if (scores.sellPressureScore < threshold) {
        directionalNotes.push(`Sell score (${scores.sellPressureScore}) below threshold (${threshold})`);
      }
      if (scores.sellPressureScore - scores.buyPressureScore < 12) {
        directionalNotes.push(
          `Score margin (+${scores.sellPressureScore - scores.buyPressureScore}) below 12 pts required`
        );
      }
      if (priceReaction.confirmation !== "BEARISH") {
        directionalNotes.push(`Price confirmation is ${priceReaction.confirmation} (BEARISH required)`);
      }
      if (w1m.deltaRatio > -0.12) {
        directionalNotes.push(`1m delta ratio (${w1m.deltaRatio.toFixed(2)}) above -0.12`);
      }
    }

    if (directionalNotes.length === 0) {
      directionalNotes.push("Balanced order flow / awaiting directional conviction");
    }

    return {
      decision: "WAIT",
      reasons: directionalNotes,
      failedGates: [],
      threshold,
      scores,
      timestamp,
      symbol: product.symbol,
      configuredLotSize: config.manualLotSize,
    };
  }

  /**
   * Builds structural Risk-Reward plan with Entry, Stop Loss, and TP1/TP2
   */
  public static buildStructuralPlan(
    direction: "LONG" | "SHORT",
    currentPrice: number,
    bars: OHLCVBar[],
    product: DeltaProduct
  ): StructuralPlan {
    const atrValues = calculateATR(bars, 14);
    const recentAtr = atrValues.length > 0 ? atrValues[atrValues.length - 1] : currentPrice * 0.01;
    const tickSize = product.tick_size || "0.1";

    // 1.5 ATR for Stop Loss, 1.5R for TP1, 2.5R for TP2
    const slDistance = Math.max(recentAtr * 1.5, currentPrice * 0.003);
    const tp1Distance = slDistance * 1.5;
    const tp2Distance = slDistance * 2.5;

    let stopLoss = 0;
    let takeProfit1 = 0;
    let takeProfit2 = 0;

    if (direction === "LONG") {
      stopLoss = roundToTickSize(currentPrice - slDistance, tickSize);
      takeProfit1 = roundToTickSize(currentPrice + tp1Distance, tickSize);
      takeProfit2 = roundToTickSize(currentPrice + tp2Distance, tickSize);
    } else {
      stopLoss = roundToTickSize(currentPrice + slDistance, tickSize);
      takeProfit1 = roundToTickSize(currentPrice - tp1Distance, tickSize);
      takeProfit2 = roundToTickSize(currentPrice - tp2Distance, tickSize);
    }

    return {
      direction,
      entryPrice: currentPrice,
      stopLoss,
      takeProfit1,
      takeProfit2,
      riskRewardRatio1: 1.5,
      riskRewardRatio2: 2.5,
      atr: recentAtr,
      riskAmountPerContract: slDistance,
    };
  }
}
