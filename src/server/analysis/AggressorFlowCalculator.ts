/**
 * APEX PRIME — Aggressor Flow Calculator
 * Computes rolling aggressive buy/sell delta, CVD, and slope metrics
 */

import { ClassifiedTrade, WindowMetrics, AggressorFlowState, AggressorSide } from "./types.ts";
import { calculateCvDSlope } from "./math.ts";

export class AggressorFlowCalculator {
  private trades: ClassifiedTrade[] = [];
  private sessionCvd = 0;
  private symbol = "";
  private totalClassifiedCount = 0;
  private totalUnknownCount = 0;
  private lastTradeTimestamp = 0;
  private lastClassifiedSide: AggressorSide = "UNKNOWN";

  // CVD timeline points for slope computation
  private cvdHistory: { time: number; cvd: number }[] = [];

  constructor(symbol: string = "") {
    this.symbol = symbol;
  }

  public reset(symbol: string): void {
    this.symbol = symbol;
    this.trades = [];
    this.cvdHistory = [];
    this.sessionCvd = 0;
    this.totalClassifiedCount = 0;
    this.totalUnknownCount = 0;
    this.lastTradeTimestamp = 0;
    this.lastClassifiedSide = "UNKNOWN";
  }

  public addTrade(trade: ClassifiedTrade): void {
    if (this.symbol && trade.symbol !== this.symbol) return;

    this.lastTradeTimestamp = trade.exchangeTimestamp;

    if (trade.side === "UNKNOWN") {
      this.totalUnknownCount++;
      return;
    }

    this.totalClassifiedCount++;
    this.lastClassifiedSide = trade.side;

    // Delta and CVD update: Buy adds notional, Sell subtracts notional
    const deltaImpact = trade.side === "BUY" ? trade.notional : -trade.notional;
    this.sessionCvd += deltaImpact;

    this.trades.push(trade);
    this.cvdHistory.push({
      time: trade.exchangeTimestamp,
      cvd: this.sessionCvd,
    });

    // Prune history older than 10 minutes to bound memory
    const cutoff = trade.exchangeTimestamp - 10 * 60 * 1000;
    this.prune(cutoff);
  }

  public addTrades(newTrades: ClassifiedTrade[]): void {
    for (const trade of newTrades) {
      this.addTrade(trade);
    }
  }

  private prune(cutoffTimestamp: number): void {
    this.trades = this.trades.filter((t) => t.exchangeTimestamp >= cutoffTimestamp);
    this.cvdHistory = this.cvdHistory.filter((pt) => pt.time >= cutoffTimestamp);
  }

  public getMetrics(currentTimestamp = Date.now()): AggressorFlowState {
    const windowsConfig: { windowSec: number; label: "5s" | "15s" | "1m" | "5m" }[] = [
      { windowSec: 5, label: "5s" },
      { windowSec: 15, label: "15s" },
      { windowSec: 60, label: "1m" },
      { windowSec: 300, label: "5m" },
    ];

    const windows = {} as Record<"5s" | "15s" | "1m" | "5m", WindowMetrics>;

    for (const cfg of windowsConfig) {
      const windowMs = cfg.windowSec * 1000;
      const startTime = currentTimestamp - windowMs;

      // Filter trades within the rolling window
      const windowTrades = this.trades.filter((t) => t.exchangeTimestamp >= startTime);

      let aggBuyNotional = 0;
      let aggSellNotional = 0;
      let classifiedTradeCount = 0;

      for (const t of windowTrades) {
        if (t.side === "BUY") {
          aggBuyNotional += t.notional;
          classifiedTradeCount++;
        } else if (t.side === "SELL") {
          aggSellNotional += t.notional;
          classifiedTradeCount++;
        }
      }

      const totalNotional = aggBuyNotional + aggSellNotional;
      const deltaNotional = aggBuyNotional - aggSellNotional;
      const deltaRatio = totalNotional > 0 ? deltaNotional / totalNotional : 0;

      // CVD change in window
      const windowCvdPoints = this.cvdHistory.filter((pt) => pt.time >= startTime);
      let cvdChange = 0;
      if (windowCvdPoints.length >= 2) {
        cvdChange = windowCvdPoints[windowCvdPoints.length - 1].cvd - windowCvdPoints[0].cvd;
      } else if (windowTrades.length > 0) {
        cvdChange = deltaNotional;
      }

      // CVD slope calculation
      const cvdSlope = calculateCvDSlope(windowCvdPoints);

      windows[cfg.label] = {
        windowSec: cfg.windowSec,
        label: cfg.label,
        aggBuyNotional,
        aggSellNotional,
        deltaNotional,
        deltaRatio,
        cvdChange,
        cvdSlope,
        classifiedTradeCount,
        unknownTradeCount: 0, // Recorded at state level
      };
    }

    return {
      symbol: this.symbol,
      sessionCvd: this.sessionCvd,
      windows,
      classifiedTradeCount: this.totalClassifiedCount,
      unknownTradeCount: this.totalUnknownCount,
      lastTradeTimestamp: this.lastTradeTimestamp,
      lastClassifiedSide: this.lastClassifiedSide,
    };
  }
}
