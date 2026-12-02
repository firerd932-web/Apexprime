/**
 * APEX PRIME — Pressure Scoring Engine
 * Weighted estimated Buy/Sell pressure model with source weights
 */

import {
  PressureScores,
  AggressorFlowState,
  OrderBookMetrics,
  PriceReaction,
  MarketTicker,
  FeedHealthReport,
} from "./types.ts";

export class PressureScoringEngine {
  // Configured default weights normalized to 1.00 (Section 3C)
  private static readonly WEIGHT_AGG_DELTA = 0.35;
  private static readonly WEIGHT_CVD_SLOPE = 0.20;
  private static readonly WEIGHT_OB_IMBALANCE = 0.15;
  private static readonly WEIGHT_PRICE_CONFIRMATION = 0.25;
  private static readonly WEIGHT_CONTEXT = 0.05;

  public static calculate(
    flowState: AggressorFlowState,
    obMetrics: OrderBookMetrics,
    priceReaction: PriceReaction,
    ticker: MarketTicker | null,
    feedHealth: FeedHealthReport
  ): PressureScores {
    const w1m = flowState.windows["1m"];
    const w15s = flowState.windows["15s"];

    // 1. Aggressive Delta component (mapped from -1..+1 to 0..100)
    // Blend 1m and 15s delta ratio
    const deltaRatio = 0.7 * w1m.deltaRatio + 0.3 * w15s.deltaRatio;
    const aggDeltaBuy = Math.min(100, Math.max(0, 50 + deltaRatio * 50));
    const aggDeltaSell = Math.min(100, Math.max(0, 50 - deltaRatio * 50));

    // 2. CVD Slope component
    // Slope > 0 indicates bullish acceleration; Slope < 0 bearish
    const slope1m = w1m.cvdSlope;
    // Normalize slope around a typical notional/sec scale
    const normalizedSlope = Math.tanh(slope1m / 100); // maps to -1..+1
    const cvdSlopeBuy = Math.min(100, Math.max(0, 50 + normalizedSlope * 50));
    const cvdSlopeSell = Math.min(100, Math.max(0, 50 - normalizedSlope * 50));

    // 3. Order-book Imbalance component (-1..+1)
    const obImbalance = obMetrics.depthWeightedImbalance;
    const obBuy = Math.min(100, Math.max(0, 50 + obImbalance * 50));
    const obSell = Math.min(100, Math.max(0, 50 - obImbalance * 50));

    // 4. Price Confirmation component
    let priceConfirmBuy = 50;
    let priceConfirmSell = 50;
    if (priceReaction.confirmation === "BULLISH") {
      priceConfirmBuy = 80;
      priceConfirmSell = 20;
    } else if (priceReaction.confirmation === "BEARISH") {
      priceConfirmBuy = 20;
      priceConfirmSell = 80;
    }

    // 5. Context (Funding & 24h Trend)
    let contextBuy = 50;
    let contextSell = 50;
    if (ticker) {
      if (ticker.priceChangePercent24h > 1.5) {
        contextBuy += 15;
        contextSell -= 15;
      } else if (ticker.priceChangePercent24h < -1.5) {
        contextBuy -= 15;
        contextSell += 15;
      }
      if (ticker.fundingRate !== undefined) {
        // High positive funding rate means longs pay shorts (potential exhaustion)
        if (ticker.fundingRate > 0.0003) {
          contextBuy -= 10;
        } else if (ticker.fundingRate < -0.0003) {
          contextSell -= 10;
        }
      }
    }
    contextBuy = Math.min(100, Math.max(0, contextBuy));
    contextSell = Math.min(100, Math.max(0, contextSell));

    // Weighted combination
    const buyPressureScore = Math.round(
      aggDeltaBuy * this.WEIGHT_AGG_DELTA +
        cvdSlopeBuy * this.WEIGHT_CVD_SLOPE +
        obBuy * this.WEIGHT_OB_IMBALANCE +
        priceConfirmBuy * this.WEIGHT_PRICE_CONFIRMATION +
        contextBuy * this.WEIGHT_CONTEXT
    );

    const sellPressureScore = Math.round(
      aggDeltaSell * this.WEIGHT_AGG_DELTA +
        cvdSlopeSell * this.WEIGHT_CVD_SLOPE +
        obSell * this.WEIGHT_OB_IMBALANCE +
        priceConfirmSell * this.WEIGHT_PRICE_CONFIRMATION +
        contextSell * this.WEIGHT_CONTEXT
    );

    // Calculate Data Quality Score (0 to 100)
    let dataQualityScore = 100;
    if (feedHealth.overall !== "LIVE_WS") {
      dataQualityScore -= 40;
    }
    if (!feedHealth.wsAckReceived) {
      dataQualityScore -= 20;
    }
    if (!feedHealth.channels.trades.subscribed || feedHealth.channels.trades.eventCount === 0) {
      dataQualityScore -= 25;
    }
    if (!feedHealth.channels.ob_updates.subscribed || feedHealth.channels.ob_updates.eventCount === 0) {
      dataQualityScore -= 20;
    }

    // Penalize if high unknown trade ratio
    const totalTrades = flowState.classifiedTradeCount + flowState.unknownTradeCount;
    if (totalTrades > 5) {
      const unknownRatio = flowState.unknownTradeCount / totalTrades;
      if (unknownRatio > 0.2) {
        dataQualityScore -= Math.min(30, Math.round(unknownRatio * 50));
      }
    }

    dataQualityScore = Math.max(0, Math.min(100, dataQualityScore));

    return {
      buyPressureScore,
      sellPressureScore,
      dataQualityScore,
      components: {
        aggressiveDeltaScore: Math.round(aggDeltaBuy),
        cvdSlopeScore: Math.round(cvdSlopeBuy),
        orderBookImbalanceScore: Math.round(obBuy),
        priceConfirmationScore: Math.round(priceConfirmBuy),
        contextScore: Math.round(contextBuy),
      },
    };
  }
}
