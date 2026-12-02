/**
 * APEX PRIME — Price Reaction Analyzer
 * Evaluates short-term price reaction, confirmation, and liquidity absorption
 */

import { OHLCVBar, PriceReaction, AggressorFlowState } from "./types.ts";

export class PriceReactionAnalyzer {
  public static analyze(
    currentPrice: number,
    recentBars: OHLCVBar[],
    flowState: AggressorFlowState
  ): PriceReaction {
    if (recentBars.length < 2 || currentPrice <= 0) {
      return {
        confirmation: "NEUTRAL",
        absorptionState: "NONE",
        priceChange1m: 0,
        priceChange1mBps: 0,
        notes: "Insufficient candle history",
      };
    }

    const lastBar = recentBars[recentBars.length - 1];
    const prevBar = recentBars[recentBars.length - 2];

    const priceChange1m = currentPrice - prevBar.close;
    const priceChange1mBps = prevBar.close > 0 ? (priceChange1m / prevBar.close) * 10000 : 0;

    const m1Window = flowState.windows["1m"];
    const delta1m = m1Window.deltaRatio;
    const aggBuyNotional = m1Window.aggBuyNotional;
    const aggSellNotional = m1Window.aggSellNotional;

    let confirmation: "BULLISH" | "BEARISH" | "NEUTRAL" = "NEUTRAL";
    if (priceChange1mBps >= 2.0 && currentPrice >= lastBar.open) {
      confirmation = "BULLISH";
    } else if (priceChange1mBps <= -2.0 && currentPrice <= lastBar.open) {
      confirmation = "BEARISH";
    }

    // Absorption Detection:
    // Heavy aggressive buying (> $10k or positive delta ratio > +0.30) but price moving down or flat
    let absorptionState: "NONE" | "BUY_ABSORPTION" | "SELL_ABSORPTION" = "NONE";
    let notes = "Standard price reaction";

    if (delta1m > 0.25 && priceChange1mBps <= -1.0) {
      absorptionState = "BUY_ABSORPTION"; // Passive limit sellers absorbing aggressive buyers
      notes = "Passive sellers absorbing aggressive buying flow";
    } else if (delta1m < -0.25 && priceChange1mBps >= 1.0) {
      absorptionState = "SELL_ABSORPTION"; // Passive limit buyers absorbing aggressive sellers
      notes = "Passive buyers absorbing aggressive selling flow";
    } else if (confirmation === "BULLISH" && delta1m > 0.1) {
      notes = "Bullish price expansion confirmed by aggressive buyer delta";
    } else if (confirmation === "BEARISH" && delta1m < -0.1) {
      notes = "Bearish price breakdown confirmed by aggressive seller delta";
    }

    return {
      confirmation,
      absorptionState,
      priceChange1m,
      priceChange1mBps,
      notes,
    };
  }
}
