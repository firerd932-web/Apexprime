/**
 * APEX PRIME — Analysis Coordinator & Lifecycle Engine
 * Coordinates Delta Market Data, Flow Calculator, Order Book, Pressure Model,
 * Entry Decision, News Gate, and Paper Execution.
 */

import {
  EngineConfig,
  DeltaProduct,
  OHLCVBar,
  MarketTicker,
  EntryDecision,
  PressureScores,
  FeedHealthReport,
  NewsGateStatus,
  PaperPosition,
  PaperOrder,
  DemoWallet,
  AggressorFlowState,
  OrderBookMetrics,
  PriceReaction,
} from "./types.ts";
import { DeltaMarketDataAdapter } from "./DeltaMarketDataAdapter.ts";
import { SelectedSymbolFeedManager } from "./SelectedSymbolFeedManager.ts";
import { AggressorFlowCalculator } from "./AggressorFlowCalculator.ts";
import { OrderBookBuilder } from "./OrderBookBuilder.ts";
import { PriceReactionAnalyzer } from "./PriceReactionAnalyzer.ts";
import { PressureScoringEngine } from "./PressureScoringEngine.ts";
import { EntryDecisionEngine } from "./EntryDecisionEngine.ts";
import { PositionMonitorService, PositionWarningAlert } from "./PositionMonitorService.ts";
import { PendingOrderGuard } from "./PendingOrderGuard.ts";
import { PaperExecutionAdapter } from "../paper/PaperExecutionAdapter.ts";
import { NewsEngine } from "./NewsEngine.ts";
import { AuditLogger } from "./AuditLogger.ts";

export type AnalysisUpdateCallback = (data: AnalysisCoordinatorState) => void;

export interface AnalysisCoordinatorState {
  engineState: "IDLE" | "CONNECTING" | "RUNNING" | "STOPPED";
  symbol: string;
  timeframe: string;
  product: DeltaProduct | null;
  config: EngineConfig;
  feedHealth: FeedHealthReport;
  ticker: MarketTicker | null;
  latestPrice: number;
  candles: OHLCVBar[];
  flowState: AggressorFlowState;
  orderBookMetrics: OrderBookMetrics;
  orderBookState: {
    bids: { price: number; size: number }[];
    asks: { price: number; size: number }[];
    source: string;
    isSequenceValid: boolean;
  };
  priceReaction: PriceReaction;
  pressureScores: PressureScores;
  entryDecision: EntryDecision;
  newsGate: NewsGateStatus;
  openPositions: PaperPosition[];
  pendingOrders: PaperOrder[];
  wallet: DemoWallet;
  recentAlerts: PositionWarningAlert[];
  lastUpdateTimestamp: number;
}

export class AnalysisCoordinator {
  private static instance: AnalysisCoordinator | null = null;

  private engineState: "IDLE" | "CONNECTING" | "RUNNING" | "STOPPED" = "IDLE";
  private selectedSymbol: string = "BTCUSD";
  private selectedTimeframe: string = "1m";
  private selectedProduct: DeltaProduct | null = null;
  private config: EngineConfig = {
    symbol: "BTCUSD",
    timeframe: "1m",
    manualLotSize: 1,
    orderType: "MARKET",
    longEnabled: true,
    shortEnabled: true,
    chaosModeEnabled: false,
    chaosThresholdBonus: 8,
    minDataQualityScore: 55,
    maxSpreadBps: 15,
    minRestingDepthUSD: 250,
    demoStartingBalance: 1000,
    demoLeverage: 10,
    dailyLossLimitUSD: 500,
    maxDailyTrades: 20,
  };

  private feedManager: SelectedSymbolFeedManager;
  private flowCalculator: AggressorFlowCalculator;
  private orderBookBuilder: OrderBookBuilder;
  private newsEngine: NewsEngine;

  private candles: OHLCVBar[] = [];
  private ticker: MarketTicker | null = null;
  private latestPrice = 0;
  private recentAlerts: PositionWarningAlert[] = [];
  private lastDecision: EntryDecision | null = null;

  private decisionInterval: NodeJS.Timeout | null = null;
  private idleChartRefreshInterval: NodeJS.Timeout | null = null;
  private liveBroadcastTimer: NodeJS.Timeout | null = null;
  private lastBroadcastAt = 0;
  private listeners: AnalysisUpdateCallback[] = [];

  public static getInstance(): AnalysisCoordinator {
    if (!AnalysisCoordinator.instance) {
      AnalysisCoordinator.instance = new AnalysisCoordinator();
    }
    return AnalysisCoordinator.instance;
  }

  private constructor() {
    this.feedManager = new SelectedSymbolFeedManager();
    this.flowCalculator = new AggressorFlowCalculator(this.selectedSymbol);
    this.orderBookBuilder = new OrderBookBuilder(this.selectedSymbol);
    this.newsEngine = new NewsEngine();

    this.setupFeedListeners();
    this.startIdleChartRefresh();
  }

  public subscribe(cb: AnalysisUpdateCallback): () => void {
    this.listeners.push(cb);
    cb(this.getState());
    return () => {
      this.listeners = this.listeners.filter((l) => l !== cb);
    };
  }

  private broadcast(): void {
    const state = this.getState();
    for (const listener of this.listeners) {
      try {
        listener(state);
      } catch (err) {
        console.error("[AnalysisCoordinator] Broadcast listener error:", err);
      }
    }
  }

  private scheduleLiveBroadcast(): void {
    const now = Date.now();
    if (now - this.lastBroadcastAt >= 250) {
      this.lastBroadcastAt = now;
      this.broadcast();
      return;
    }
    if (!this.liveBroadcastTimer) {
      this.liveBroadcastTimer = setTimeout(() => {
        this.liveBroadcastTimer = null;
        this.lastBroadcastAt = Date.now();
        this.broadcast();
      }, 250);
    }
  }

  private getTimeframeSeconds(tf: string): number {
    const map: Record<string, number> = {
      "1m": 60,
      "3m": 180,
      "5m": 300,
      "15m": 900,
      "30m": 1800,
      "1h": 3600,
      "2h": 7200,
      "4h": 14400,
      "1d": 86400,
    };
    return map[tf] || 60;
  }

  /**
   * Public chart-only REST refresh while IDLE or STOPPED.
   * Keeps historical candles & ticker fresh on the chart without starting strategy/order-flow analysis.
   */
  private startIdleChartRefresh(): void {
    if (this.idleChartRefreshInterval) clearInterval(this.idleChartRefreshInterval);
    this.idleChartRefreshInterval = setInterval(async () => {
      if (this.engineState !== "IDLE" && this.engineState !== "STOPPED") return;
      if (!this.selectedSymbol) return;
      try {
        const [bars, tick] = await Promise.all([
          DeltaMarketDataAdapter.fetchHistoricalCandles(
            this.selectedSymbol,
            this.selectedTimeframe,
            100
          ),
          DeltaMarketDataAdapter.fetchTicker(this.selectedSymbol),
        ]);
        if (this.engineState !== "IDLE" && this.engineState !== "STOPPED") return;

        let changed = false;
        if (bars.length > 0) {
          this.candles = bars;
          changed = true;
        }
        if (tick) {
          this.ticker = tick;
          const p = tick.lastPrice || tick.markPrice;
          if (p > 0) {
            this.latestPrice = p;
            this.applyPriceTickToLiveCandle(p, Math.floor(Date.now() / 1000));
          }
          changed = true;
        }
        if (changed) {
          this.broadcast();
        }
      } catch {
        // Non-fatal background chart refresh
      }
    }, 5000);
  }

  private setupFeedListeners(): void {
    this.feedManager.onEvent((eventType, data) => {
      if (this.engineState === "IDLE") return; // Non-negotiable: ignore feed events in IDLE

      switch (eventType) {
        case "trades":
          this.flowCalculator.addTrades(data);
          if (data.length > 0) {
            const lastTrade = data[data.length - 1];
            this.latestPrice = lastTrade.price;
            this.applyPriceTickToLiveCandle(
              lastTrade.price,
              Math.floor((lastTrade.exchangeTimestamp || Date.now()) / 1000)
            );
            this.onPriceUpdate(lastTrade.price);
            this.scheduleLiveBroadcast();
          }
          break;

        case "order_book_snapshot":
          this.orderBookBuilder.applySnapshot(
            data.bids,
            data.asks,
            data.sequence || 0,
            data.source || "WS_SNAPSHOT",
            data.checksum
          );
          if (data.source === "WS_SNAPSHOT") {
            this.scheduleLiveBroadcast();
          }
          break;

        case "order_book_update":
          this.orderBookBuilder.applyUpdate(
            data.bids,
            data.asks,
            data.sequence || 0,
            data.checksum
          );
          if (!this.orderBookBuilder.getState().isSequenceValid) {
            this.feedManager.resyncOrderBook();
          }
          break;

        case "ticker":
          this.ticker = {
            ...data,
            high24h: data.high24h > 0 ? data.high24h : this.ticker?.high24h ?? 0,
            low24h: data.low24h > 0 ? data.low24h : this.ticker?.low24h ?? 0,
            volume24h: data.volume24h > 0 ? data.volume24h : this.ticker?.volume24h ?? 0,
            priceChange24h:
              data.priceChange24h !== 0
                ? data.priceChange24h
                : this.ticker?.priceChange24h ?? 0,
            priceChangePercent24h:
              data.priceChangePercent24h !== 0
                ? data.priceChangePercent24h
                : this.ticker?.priceChangePercent24h ?? 0,
            openInterest: data.openInterest ?? this.ticker?.openInterest,
            fundingRate: data.fundingRate ?? this.ticker?.fundingRate,
          };
          if (data.lastPrice > 0) {
            this.latestPrice = data.lastPrice;
            this.applyPriceTickToLiveCandle(data.lastPrice, Math.floor(Date.now() / 1000));
            this.onPriceUpdate(data.lastPrice);
            this.scheduleLiveBroadcast();
          }
          break;

        case "mark_price":
          if (data.price > 0) {
            this.onPriceUpdate(data.price);
          }
          break;

        case "candle":
          this.updateLiveCandle(data);
          this.scheduleLiveBroadcast();
          break;

        case "status_change":
          this.broadcast();
          break;
      }
    });
  }

  private onPriceUpdate(price: number): void {
    if (!this.selectedProduct || price <= 0) return;

    // 1. Update mark price and unrealized PnL of open positions
    PaperExecutionAdapter.updatePositionsMarkPrice(this.selectedProduct, price);

    // 2. Check pending limit orders
    const obMetrics = this.orderBookBuilder.getMetrics();
    PaperExecutionAdapter.checkPendingFills(
      this.selectedProduct,
      price,
      obMetrics,
      this.config.demoLeverage
    );

    // 3. Monitor existing positions (CRITICAL: Monitor-only, NO auto close)
    const positions = PaperExecutionAdapter.getOpenPositions();
    if (positions.length > 0) {
      const flowState = this.flowCalculator.getMetrics();
      const scores = this.computeScores(flowState, obMetrics);
      for (const pos of positions) {
        const check = PositionMonitorService.checkWarnings(pos, price, scores, flowState);
        if (check.newAlerts.length > 0) {
          this.recentAlerts.unshift(...check.newAlerts);
          if (this.recentAlerts.length > 20) this.recentAlerts.pop();
          for (const al of check.newAlerts) {
            AuditLogger.log("POSITION", pos.symbol, `${al.title}: ${al.message}`);
          }
        }
      }
    }
  }

  private applyPriceTickToLiveCandle(price: number, timestampSec: number): void {
    if (price <= 0 || this.candles.length === 0) return;
    const tfSec = this.getTimeframeSeconds(this.selectedTimeframe);
    const bucketTime = Math.floor(timestampSec / tfSec) * tfSec;
    const last = this.candles[this.candles.length - 1];

    if (bucketTime === last.time) {
      this.candles[this.candles.length - 1] = {
        ...last,
        high: Math.max(last.high, price),
        low: Math.min(last.low, price),
        close: price,
      };
    } else if (bucketTime > last.time) {
      this.candles.push({
        time: bucketTime,
        open: last.close || price,
        high: Math.max(last.close || price, price),
        low: Math.min(last.close || price, price),
        close: price,
        volume: 0,
      });
      if (this.candles.length > 200) {
        this.candles.shift();
      }
    }
  }

  private updateLiveCandle(candle: OHLCVBar): void {
    if (this.candles.length === 0) {
      this.candles.push(candle);
      return;
    }

    const last = this.candles[this.candles.length - 1];
    if (last.time === candle.time) {
      // Update existing forming candle
      this.candles[this.candles.length - 1] = {
        ...candle,
        high: Math.max(candle.high, this.latestPrice > 0 ? Math.max(candle.high, last.high) : candle.high),
        low: Math.min(candle.low, this.latestPrice > 0 ? Math.min(candle.low, last.low) : candle.low),
      };
    } else if (candle.time > last.time) {
      // New candle arrived
      this.candles.push(candle);
      if (this.candles.length > 200) {
        this.candles.shift();
      }
    }
  }

  /**
   * Initializes market selection and loads chart candles; switches live WS feed if engine is active
   */
  public async selectMarket(symbol: string, timeframe?: string): Promise<void> {
    this.selectedSymbol = symbol;
    if (timeframe) this.selectedTimeframe = timeframe;
    this.config.symbol = symbol;
    if (timeframe) this.config.timeframe = timeframe;

    // Fetch product specs
    const products = await DeltaMarketDataAdapter.fetchAllProducts();
    this.selectedProduct = products.find((p) => p.symbol === symbol) || null;

    // Reset calculators for new symbol
    this.flowCalculator.reset(symbol);
    this.orderBookBuilder.reset(symbol);
    this.lastDecision = null;

    // Load historical candles for chart display (Allowed in IDLE per Section 5B)
    this.candles = await DeltaMarketDataAdapter.fetchHistoricalCandles(
      symbol,
      this.selectedTimeframe,
      100
    );

    // Seed recent ticker
    const tick = await DeltaMarketDataAdapter.fetchTicker(symbol);
    if (tick) {
      this.ticker = tick;
      this.latestPrice = tick.lastPrice || tick.markPrice;
    }

    // If engine is currently running, switch the live WS feed to the new symbol/timeframe
    if (this.engineState === "RUNNING" || this.engineState === "CONNECTING") {
      await this.feedManager.switchSymbol(this.selectedSymbol, this.selectedTimeframe);
    }

    this.broadcast();
  }

  /**
   * START ENGINE: Non-negotiable explicit user trigger (Section 5C)
   */
  public async startEngine(): Promise<{ success: boolean; message: string }> {
    if (this.engineState === "RUNNING") {
      return { success: true, message: "Engine is already running" };
    }

    if (!this.selectedProduct) {
      const products = await DeltaMarketDataAdapter.fetchAllProducts();
      this.selectedProduct = products.find((p) => p.symbol === this.selectedSymbol) || null;
    }

    if (!this.selectedProduct) {
      return { success: false, message: "No Delta product selected" };
    }

    this.engineState = "CONNECTING";
    AuditLogger.log(
      "DECISION",
      this.selectedSymbol,
      `START ENGINE requested: Initializing public streams & warmup for ${this.selectedSymbol}`
    );
    this.broadcast();

    // 1. Start news engine
    this.newsEngine.start();

    // 2. Start Selected Symbol WebSocket feed
    await this.feedManager.start(this.selectedSymbol, this.selectedTimeframe);

    // 3. Mark state RUNNING
    this.engineState = "RUNNING";

    // 4. Start deterministic decision loop (every 1 second)
    if (this.decisionInterval) clearInterval(this.decisionInterval);
    this.decisionInterval = setInterval(() => {
      this.evaluateStep();
    }, 1000);

    this.broadcast();
    return { success: true, message: "Engine started successfully" };
  }

  /**
   * STOP ENGINE: Pauses strategy evaluation, leaves filled position open (Section 5D)
   */
  public stopEngine(): { success: boolean; message: string } {
    this.engineState = "STOPPED";

    if (this.decisionInterval) {
      clearInterval(this.decisionInterval);
      this.decisionInterval = null;
    }

    // Cancel pending unfilled orders if any (Section 5D)
    PaperExecutionAdapter.cancelAllPendingForSymbol(this.selectedSymbol, "Engine stopped by user");

    // Stop WebSocket stream and news engine
    this.feedManager.stop();
    this.newsEngine.stop();

    AuditLogger.log(
      "DECISION",
      this.selectedSymbol,
      "ENGINE STOPPED: Live order-flow analysis paused. Open positions remain manual-close only."
    );

    this.broadcast();
    return {
      success: true,
      message: "Engine stopped. Active positions remain protected for manual close.",
    };
  }

  /**
   * Evaluates one analysis step
   */
  private evaluateStep(): void {
    if (this.engineState !== "RUNNING" || !this.selectedProduct) return;

    const flowState = this.flowCalculator.getMetrics();
    const obMetrics = this.orderBookBuilder.getMetrics();
    const obState = this.orderBookBuilder.getState();
    const priceReaction = PriceReactionAnalyzer.analyze(this.latestPrice, this.candles, flowState);
    const feedHealth = this.feedManager.getHealthReport();
    const newsGate = this.newsEngine.getStatus();
    const scores = PressureScoringEngine.calculate(
      flowState,
      obMetrics,
      priceReaction,
      this.ticker,
      feedHealth
    );

    const positions = PaperExecutionAdapter.getOpenPositions();
    const pendings = PaperExecutionAdapter.getPendingOrders();
    const hasActive =
      positions.some((p) => p.symbol === this.selectedSymbol) ||
      pendings.some((p) => p.symbol === this.selectedSymbol);

    // Check pending order timeout / run-away guards
    for (const ord of pendings) {
      const guard = PendingOrderGuard.shouldCancelPending(
        ord,
        this.latestPrice,
        feedHealth,
        this.selectedProduct,
        this.engineState === "RUNNING"
      );
      if (guard.shouldCancel) {
        PaperExecutionAdapter.cancelPendingOrder(ord.id, guard.reason);
      }
    }

    // Run deterministic APEX Entry Decision Engine
    const decision = EntryDecisionEngine.evaluate(
      this.selectedProduct,
      this.config,
      flowState,
      obMetrics,
      obState,
      priceReaction,
      scores,
      feedHealth,
      newsGate,
      this.candles,
      this.latestPrice,
      hasActive,
      true
    );

    this.lastDecision = decision;

    // Automatic Paper Order Submission if setup passed all gates! (Section 5C.9)
    if (decision.decision === "BUY" || decision.decision === "SELL") {
      const dir = decision.decision === "BUY" ? "BUY" : "SELL";
      const result = PaperExecutionAdapter.createOrder(
        this.selectedProduct,
        dir,
        this.config.manualLotSize,
        this.config.orderType,
        this.latestPrice,
        decision.suggestedPlan,
        obMetrics,
        this.config.demoLeverage
      );

      if (result.success) {
        AuditLogger.log(
          "ORDER",
          this.selectedSymbol,
          `APEX confirmed setup triggered simulated paper order: ${dir} ${this.config.manualLotSize} contracts`,
          { decisionReasons: decision.reasons }
        );
      }
    }

    this.broadcast();
  }

  private computeScores(flowState: AggressorFlowState, obMetrics: OrderBookMetrics): PressureScores {
    const priceReaction = PriceReactionAnalyzer.analyze(this.latestPrice, this.candles, flowState);
    const feedHealth = this.feedManager.getHealthReport();
    return PressureScoringEngine.calculate(
      flowState,
      obMetrics,
      priceReaction,
      this.ticker,
      feedHealth
    );
  }

  public updateConfig(newConfig: Partial<EngineConfig>): void {
    this.config = { ...this.config, ...newConfig };
    AuditLogger.log("DECISION", this.selectedSymbol, "Engine configuration updated", { newConfig });
    this.broadcast();
  }

  public getState(): AnalysisCoordinatorState {
    const flowState = this.flowCalculator.getMetrics();
    const obMetrics = this.orderBookBuilder.getMetrics();
    const obState = this.orderBookBuilder.getState();
    const priceReaction = PriceReactionAnalyzer.analyze(this.latestPrice, this.candles, flowState);
    const feedHealth = this.feedManager.getHealthReport();
    const newsGate = this.newsEngine.getStatus();
    const scores = PressureScoringEngine.calculate(
      flowState,
      obMetrics,
      priceReaction,
      this.ticker,
      feedHealth
    );

    const defaultDecision: EntryDecision = this.lastDecision || {
      decision: this.engineState === "IDLE" ? "WAIT" : "WAIT",
      reasons:
        this.engineState === "IDLE"
          ? ["ENGINE IDLE — PRESS START TO ANALYSE"]
          : ["Warming up live feed and order-flow windows..."],
      failedGates: [],
      threshold: 60,
      scores,
      timestamp: Date.now(),
      symbol: this.selectedSymbol,
      configuredLotSize: this.config.manualLotSize,
    };

    return {
      engineState: this.engineState,
      symbol: this.selectedSymbol,
      timeframe: this.selectedTimeframe,
      product: this.selectedProduct,
      config: this.config,
      feedHealth,
      ticker: this.ticker,
      latestPrice: this.latestPrice,
      candles: [...this.candles],
      flowState,
      orderBookMetrics: obMetrics,
      orderBookState: {
        bids: obState.bids.slice(0, 15),
        asks: obState.asks.slice(0, 15),
        source: obState.source,
        isSequenceValid: obState.isSequenceValid,
      },
      priceReaction,
      pressureScores: scores,
      entryDecision: defaultDecision,
      newsGate,
      openPositions: PaperExecutionAdapter.getOpenPositions(),
      pendingOrders: PaperExecutionAdapter.getPendingOrders(),
      wallet: PaperExecutionAdapter.getWallet(),
      recentAlerts: this.recentAlerts,
      lastUpdateTimestamp: Date.now(),
    };
  }
}
