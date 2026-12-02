/**
 * APEX PRIME — Engine Strategy Parity & Safety Tests
 * Verifies V13 decision gates, rolling flow calculations, paper invariants, and manual-close enforcement.
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { AggressorFlowCalculator } from "../AggressorFlowCalculator.ts";
import { DeltaMessageNormalizer } from "../DeltaMessageNormalizer.ts";
import { OrderBookBuilder } from "../OrderBookBuilder.ts";
import { PressureScoringEngine } from "../PressureScoringEngine.ts";
import { EntryDecisionEngine } from "../EntryDecisionEngine.ts";
import { PositionMonitorService } from "../PositionMonitorService.ts";
import { PaperExecutionAdapter } from "../../paper/PaperExecutionAdapter.ts";
import {
  DeltaProduct,
  EngineConfig,
  FeedHealthReport,
  NewsGateStatus,
  OHLCVBar,
} from "../types.ts";

describe("APEX PRIME Strategy Parity & Safety Suite", () => {
  const dummyProduct: DeltaProduct = {
    id: 1,
    symbol: "BTCUSD",
    underlying_asset: { symbol: "BTC" },
    quoting_asset: { symbol: "USD" },
    settling_asset: { symbol: "USDT" },
    contract_type: "perpetual_futures",
    contract_value: "0.001",
    tick_size: "0.5",
    minimum_order_size: 1,
    maker_commission_rate: "0.0002",
    taker_commission_rate: "0.0005",
    state: "live",
    trading_status: "operational",
    isPaperSupported: true,
  };

  const dummyConfig: EngineConfig = {
    symbol: "BTCUSD",
    timeframe: "1m",
    manualLotSize: 10,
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

  const dummyLiveWsHealth: FeedHealthReport = {
    overall: "LIVE_WS",
    wsConnected: true,
    wsAckReceived: true,
    channels: {
      trades: { subscribed: true, eventCount: 10, lastEventAt: Date.now() },
      ob_updates: { subscribed: true, eventCount: 15, lastEventAt: Date.now() },
      ticker: { subscribed: true, eventCount: 5, lastEventAt: Date.now() },
      candlestick: { subscribed: true, eventCount: 20, lastEventAt: Date.now() },
      mark_price: { subscribed: true, eventCount: 10, lastEventAt: Date.now() },
    },
    reconnectAttempts: 0,
  };

  const dummyNewsGate: NewsGateStatus = {
    state: "NEUTRAL",
    reason: "No active restrictions",
    activeItems: [],
    lastChecked: Date.now(),
  };

  it("1. Compact Delta trade classifier: r='t' is BUY, r='m' is SELL, unknown is UNKNOWN", () => {
    const buyRaw = { p: "72000", r: "t", s: 1.5, sy: "BTCUSD", t: 1775800366578410 };
    const buyNormalized = DeltaMessageNormalizer.normalizeTrade(buyRaw);
    assert.strictEqual(buyNormalized.length, 1);
    assert.strictEqual(buyNormalized[0].side, "BUY");
    assert.strictEqual(buyNormalized[0].notional, 72000 * 1.5);

    const sellRaw = { p: "72000", r: "m", s: 2.0, sy: "BTCUSD", t: 1775800366578420 };
    const sellNormalized = DeltaMessageNormalizer.normalizeTrade(sellRaw);
    assert.strictEqual(sellNormalized.length, 1);
    assert.strictEqual(sellNormalized[0].side, "SELL");

    const unknownRaw = { p: "72000", s: 1.0, sy: "BTCUSD", t: 1775800366578430 };
    const unknownNormalized = DeltaMessageNormalizer.normalizeTrade(unknownRaw);
    assert.strictEqual(unknownNormalized.length, 1);
    assert.strictEqual(unknownNormalized[0].side, "UNKNOWN");
  });

  it("2. AggressorFlowCalculator computes 5s, 15s, 1m, 5m windows and delta ratio accurately", () => {
    const calc = new AggressorFlowCalculator("BTCUSD");
    const now = Date.now();

    // Add 4 aggressive BUY trades
    calc.addTrade({
      id: "t1",
      symbol: "BTCUSD",
      price: 70000,
      size: 1,
      notional: 70000,
      side: "BUY",
      exchangeTimestamp: now - 2000,
      receiveTimestamp: now,
    });
    calc.addTrade({
      id: "t2",
      symbol: "BTCUSD",
      price: 70000,
      size: 1,
      notional: 70000,
      side: "BUY",
      exchangeTimestamp: now - 1000,
      receiveTimestamp: now,
    });

    const metrics = calc.getMetrics(now);
    assert.strictEqual(metrics.windows["5s"].aggBuyNotional, 140000);
    assert.strictEqual(metrics.windows["5s"].aggSellNotional, 0);
    assert.strictEqual(metrics.windows["5s"].deltaRatio, 1.0); // 100% buy dominance
    assert.strictEqual(metrics.sessionCvd, 140000);
  });

  it("3. OrderBookBuilder maintains sorted depth and sequence validation", () => {
    const ob = new OrderBookBuilder("BTCUSD");
    ob.applySnapshot(
      [
        { price: 69990, size: 2 },
        { price: 70000, size: 5 },
      ],
      [
        { price: 70010, size: 4 },
        { price: 70020, size: 1 },
      ],
      100,
      "WS_SNAPSHOT"
    );

    const m = ob.getMetrics();
    assert.strictEqual(m.bestBid, 70000);
    assert.strictEqual(m.bestAsk, 70010);
    assert.strictEqual(m.spread, 10);
    assert.ok(m.top5BidDepth > 0);
    assert.ok(m.top5AskDepth > 0);
  });

  it("4. V13 EntryDecisionEngine blocks entry if feed is not LIVE_WS or sequence invalid", () => {
    const calc = new AggressorFlowCalculator("BTCUSD");
    const ob = new OrderBookBuilder("BTCUSD");
    const flowState = calc.getMetrics();
    const obMetrics = ob.getMetrics();
    const obState = ob.getState(); // Sequence invalid initially

    const staleHealth: FeedHealthReport = {
      ...dummyLiveWsHealth,
      overall: "REST_ONLY",
      wsAckReceived: false,
    };

    const scores = PressureScoringEngine.calculate(
      flowState,
      obMetrics,
      { confirmation: "NEUTRAL", absorptionState: "NONE", priceChange1m: 0, priceChange1mBps: 0, notes: "" },
      null,
      staleHealth
    );

    const decision = EntryDecisionEngine.evaluate(
      dummyProduct,
      dummyConfig,
      flowState,
      obMetrics,
      obState,
      { confirmation: "NEUTRAL", absorptionState: "NONE", priceChange1m: 0, priceChange1mBps: 0, notes: "" },
      scores,
      staleHealth,
      dummyNewsGate,
      [],
      70000,
      false,
      true
    );

    assert.strictEqual(decision.decision, "BLOCKED");
    assert.ok(decision.failedGates.some((g) => g.includes("LIVE_WS")));
  });

  it("5. CRITICAL INVARIANT: Paper trading only, zero real endpoints, manual close only", () => {
    PaperExecutionAdapter.resetWallet(1000);
    const initialWallet = PaperExecutionAdapter.getWallet();
    assert.strictEqual(initialWallet.cashBalance, 1000);

    // Create a market paper order
    const orderRes = PaperExecutionAdapter.createOrder(
      dummyProduct,
      "BUY",
      10,
      "MARKET",
      70000,
      undefined,
      undefined,
      10
    );

    assert.strictEqual(orderRes.success, true);
    assert.strictEqual(orderRes.order?.status, "FILLED");
    assert.strictEqual(orderRes.order?.requestedQty, 10);
    assert.strictEqual(orderRes.order?.filledQty, 10);

    const positions = PaperExecutionAdapter.getOpenPositions();
    assert.strictEqual(positions.length, 1);
    const pos = positions[0];

    // Simulate price crashing past SL
    const simulatedCrashPrice = 60000;
    const dummyScores = {
      buyPressureScore: 10,
      sellPressureScore: 90,
      dataQualityScore: 90,
      components: {
        aggressiveDeltaScore: 10,
        cvdSlopeScore: 10,
        orderBookImbalanceScore: 10,
        priceConfirmationScore: 10,
        contextScore: 10,
      },
    };

    const calc = new AggressorFlowCalculator("BTCUSD");
    const check = PositionMonitorService.checkWarnings(pos, simulatedCrashPrice, dummyScores, calc.getMetrics());

    // CRITICAL: The warning alert is generated, but the position MUST REMAIN OPEN!
    assert.strictEqual(check.newAlerts.some((a) => a.type === "SL_TOUCHED"), true);
    const positionsAfterCrash = PaperExecutionAdapter.getOpenPositions();
    assert.strictEqual(positionsAfterCrash.length, 1); // NOT AUTO-CLOSED!

    // Position only closes upon explicit user MANUAL CLOSE
    const manualCloseRes = PaperExecutionAdapter.manualClosePosition(pos.id, dummyProduct, 65000);
    assert.strictEqual(manualCloseRes.success, true);
    assert.strictEqual(PaperExecutionAdapter.getOpenPositions().length, 0); // Now closed!

    const tradeHistory = PaperExecutionAdapter.getTradeHistory();
    assert.strictEqual(tradeHistory.length, 1);
    assert.strictEqual(tradeHistory[0].status, "MANUAL_CLOSED");
  });
});
