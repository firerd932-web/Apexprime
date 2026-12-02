/**
 * APEX PRIME — Selected Symbol Feed Manager
 * Manages public WebSocket stream for the single selected Delta India contract
 * Enforces strict subscription handshake, channel health tracking, and V13 pitfall fixes.
 */

import WebSocket from "ws";
import {
  FeedHealthReport,
  ChannelHealth,
  FeedState,
  ClassifiedTrade,
  OrderBookLevel,
  MarketTicker,
  OHLCVBar,
} from "./types.ts";
import { DeltaMessageNormalizer } from "./DeltaMessageNormalizer.ts";
import { DeltaMarketDataAdapter } from "./DeltaMarketDataAdapter.ts";

export type FeedEventHandler = (eventType: string, data: any) => void;

export class SelectedSymbolFeedManager {
  private static readonly WS_URL = "wss://public-socket.india.delta.exchange";
  private symbol: string = "";
  private timeframe: string = "1m";
  private ws: WebSocket | null = null;
  private isExplicitlyStopped: boolean = true;
  private reconnectAttempts = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private lastHeartbeatAt = 0;
  private sessionStartedAt = 0;
  private lastResyncAt = 0;
  private lastCloseCode?: number;
  private lastCloseReason?: string;
  private eventHandlers: FeedEventHandler[] = [];

  // Feed health state
  private healthReport: FeedHealthReport = {
    overall: "IDLE",
    wsConnected: false,
    wsAckReceived: false,
    channels: {
      trades: { subscribed: false, eventCount: 0 },
      ob_updates: { subscribed: false, eventCount: 0 },
      ticker: { subscribed: false, eventCount: 0 },
      candlestick: { subscribed: false, eventCount: 0 },
      mark_price: { subscribed: false, eventCount: 0 },
    },
    reconnectAttempts: 0,
  };

  constructor() {}

  public onEvent(handler: FeedEventHandler): void {
    this.eventHandlers.push(handler);
  }

  private emit(eventType: string, data: any): void {
    for (const h of this.eventHandlers) {
      try {
        h(eventType, data);
      } catch (err) {
        console.error(`[SelectedSymbolFeedManager] Event handler error (${eventType}):`, err);
      }
    }
  }

  public getHealthReport(): FeedHealthReport {
    const now = Date.now();
    const rep: FeedHealthReport = {
      ...this.healthReport,
      channels: {
        trades: { ...this.healthReport.channels.trades },
        ob_updates: { ...this.healthReport.channels.ob_updates },
        ticker: { ...this.healthReport.channels.ticker },
        candlestick: { ...this.healthReport.channels.candlestick },
        mark_price: { ...this.healthReport.channels.mark_price },
      },
    };

    // Update ages
    for (const chKey of Object.keys(rep.channels) as (keyof typeof rep.channels)[]) {
      const ch = rep.channels[chKey];
      if (ch && ch.lastEventAt) {
        ch.ageMs = now - ch.lastEventAt;
      }
    }

    // Determine overall feed state
    if (this.isExplicitlyStopped) {
      rep.overall = "IDLE";
    } else if (!rep.wsConnected) {
      rep.overall = this.reconnectAttempts > 0 ? "CONNECTING" : "DISCONNECTED";
    } else if (!rep.wsAckReceived) {
      rep.overall = "CONNECTING";
    } else {
      const sessionAge = this.sessionStartedAt > 0 ? now - this.sessionStartedAt : 0;
      const bookAge = rep.channels.ob_updates.ageMs;
      const tickerAge = rep.channels.ticker.ageMs;
      const tradeAge = rep.channels.trades.ageMs;

      // Wait briefly during initial snapshot arrival right after WS ack
      if (bookAge === undefined && tickerAge === undefined && sessionAge < 5_000) {
        rep.overall = "CONNECTING";
      } else {
        const bookFresh = bookAge !== undefined && bookAge <= 30_000;
        const tickerFresh = tickerAge !== undefined && tickerAge <= 30_000;
        const tradeFreshOrWarming =
          (tradeAge !== undefined && tradeAge <= 180_000) ||
          (tradeAge === undefined && (sessionAge < 180_000 || bookFresh || tickerFresh));

        if (bookFresh && tradeFreshOrWarming) {
          rep.overall = "LIVE_WS";
        } else {
          rep.overall = "STALE";
        }
      }
    }

    this.healthReport = rep;
    return rep;
  }

  /**
   * Starts live public market data feed for selected symbol
   */
  public async start(symbol: string, timeframe: string = "1m"): Promise<void> {
    if (!symbol) return;
    this.symbol = symbol;
    this.timeframe = timeframe;
    this.isExplicitlyStopped = false;
    this.sessionStartedAt = Date.now();

    // Reset health for new session
    this.healthReport = {
      overall: "CONNECTING",
      wsConnected: false,
      wsAckReceived: false,
      channels: {
        trades: { subscribed: false, eventCount: 0 },
        ob_updates: { subscribed: false, eventCount: 0 },
        ticker: { subscribed: false, eventCount: 0 },
        candlestick: { subscribed: false, eventCount: 0 },
        mark_price: { subscribed: false, eventCount: 0 },
      },
      reconnectAttempts: this.reconnectAttempts,
    };

    // 1. Fetch initial REST order book snapshot as bootstrap baseline
    this.bootstrapRestSnapshot(symbol);

    // 2. Connect public WebSocket
    this.connectWs();
  }

  /**
   * Stops live analysis stream
   */
  public stop(): void {
    this.isExplicitlyStopped = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }

    if (this.ws) {
      const oldWs = this.ws;
      this.ws = null;
      try {
        this.unsubscribeFromSocket(oldWs);
        oldWs.removeAllListeners();
        oldWs.close(1000, "Engine stopped by user");
      } catch {
        // Safe close
      }
    }

    this.healthReport.overall = "IDLE";
    this.healthReport.wsConnected = false;
    this.healthReport.wsAckReceived = false;
    this.emit("status_change", this.getHealthReport());
  }

  /**
   * Switches symbol dynamically
   */
  public async switchSymbol(newSymbol: string, timeframe?: string): Promise<void> {
    if (newSymbol === this.symbol && (!timeframe || timeframe === this.timeframe)) return;
    this.stop();
    await this.start(newSymbol, timeframe || this.timeframe);
  }

  /**
   * Requests a fresh WS order book snapshot if sequence drifted
   */
  public resyncOrderBook(): void {
    const now = Date.now();
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.symbol) return;
    if (now - this.lastResyncAt < 3_000) return;
    this.lastResyncAt = now;
    try {
      this.ws.send(
        JSON.stringify({
          type: "unsubscribe",
          payload: { channels: [{ name: "ob_updates", symbols: [this.symbol] }] },
        })
      );
      this.ws.send(
        JSON.stringify({
          type: "subscribe",
          payload: { channels: [{ name: "ob_updates", symbols: [this.symbol] }] },
        })
      );
    } catch {
      // Ignored
    }
  }

  private async bootstrapRestSnapshot(symbol: string): Promise<void> {
    try {
      const snap = await DeltaMarketDataAdapter.fetchOrderBookSnapshot(symbol);
      if (snap.bids.length > 0 || snap.asks.length > 0) {
        // NOTE PITFALL FIX: Source is REST_SNAPSHOT, wsAckReceived remains false!
        this.emit("order_book_snapshot", {
          symbol,
          bids: snap.bids,
          asks: snap.asks,
          source: "REST_SNAPSHOT",
        });
      }

      const ticker = await DeltaMarketDataAdapter.fetchTicker(symbol);
      if (ticker) {
        this.emit("ticker", ticker);
      }
    } catch (err) {
      console.warn("[SelectedSymbolFeedManager] REST bootstrap notice:", err);
    }
  }

  private connectWs(): void {
    if (this.isExplicitlyStopped || !this.symbol) return;

    try {
      const socket = new WebSocket(SelectedSymbolFeedManager.WS_URL, {
        headers: {
          "User-Agent": "APEX-Paper-Trading-App/1.0",
        },
      });
      this.ws = socket;

      socket.on("open", () => {
        if (this.ws !== socket || this.isExplicitlyStopped) return;
        this.healthReport.wsConnected = true;
        this.reconnectAttempts = 0;
        this.healthReport.reconnectAttempts = 0;
        this.startHeartbeat();
        this.subscribeChannels();
        this.emit("status_change", this.getHealthReport());
      });

      socket.on("message", (data: WebSocket.RawData) => {
        if (this.ws !== socket || this.isExplicitlyStopped) return;
        this.handleMessage(data);
      });

      socket.on("error", (err: Error) => {
        if (this.ws !== socket) return;
        console.warn("[SelectedSymbolFeedManager] WebSocket error:", err.message);
      });

      socket.on("close", (code: number, reason: Buffer) => {
        if (this.ws !== socket) return;
        this.healthReport.wsConnected = false;
        this.healthReport.wsAckReceived = false;
        this.lastCloseCode = code;
        this.lastCloseReason = reason.toString() || `Close code ${code}`;
        this.healthReport.lastCloseCode = code;
        this.healthReport.lastCloseReason = this.lastCloseReason;

        for (const k of Object.keys(this.healthReport.channels) as (keyof typeof this.healthReport.channels)[]) {
          const ch = this.healthReport.channels[k];
          if (ch) ch.subscribed = false;
        }

        this.emit("status_change", this.getHealthReport());

        if (!this.isExplicitlyStopped) {
          this.scheduleReconnect();
        }
      });
    } catch (err) {
      console.error("[SelectedSymbolFeedManager] Connection error:", err);
      this.scheduleReconnect();
    }
  }

  private subscribeChannels(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    const candleChannel = `candlestick_${this.timeframe}`;
    const subscribeMsg = {
      type: "subscribe",
      payload: {
        channels: [
          { name: "trades", symbols: [this.symbol] },
          { name: "ob_updates", symbols: [this.symbol] },
          { name: "ticker", symbols: [this.symbol] },
          { name: "mark_price", symbols: [`MARK:${this.symbol}`] },
          { name: "funding_rate", symbols: [this.symbol] },
          { name: candleChannel, symbols: [this.symbol] },
          { name: "system_status" },
          { name: "product_updates" },
        ],
      },
    };

    this.ws.send(JSON.stringify(subscribeMsg));
  }

  private unsubscribeFromSocket(socket: WebSocket): void {
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    try {
      const candleChannel = `candlestick_${this.timeframe}`;
      const unsubMsg = {
        type: "unsubscribe",
        payload: {
          channels: [
            { name: "trades", symbols: [this.symbol] },
            { name: "ob_updates", symbols: [this.symbol] },
            { name: "ticker", symbols: [this.symbol] },
            { name: "mark_price", symbols: [`MARK:${this.symbol}`] },
            { name: "funding_rate", symbols: [this.symbol] },
            { name: candleChannel, symbols: [this.symbol] },
          ],
        },
      };
      socket.send(JSON.stringify(unsubMsg));
    } catch {
      // Ignored during shutdown
    }
  }

  private handleMessage(rawData: WebSocket.RawData): void {
    try {
      const text = rawData.toString();
      const msg = JSON.parse(text);

      // Handle Ping / Heartbeat
      if (msg.type === "ping" || msg.type === "heartbeat") {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: "pong" }));
        }
        this.lastHeartbeatAt = Date.now();
        return;
      }

      // Handle Subscription Acknowledgment
      if (msg.type === "subscriptions" || msg.type === "subscribed") {
        this.healthReport.wsAckReceived = true;
        const now = Date.now();
        const channels = msg.channels || msg.result?.channels || [];

        for (const ch of channels) {
          const chName = typeof ch === "string" ? ch : ch.name;
          if (chName === "trades") {
            this.healthReport.channels.trades.subscribed = true;
            this.healthReport.channels.trades.lastAckAt = now;
          } else if (chName === "ob_updates" || chName === "l2_updates") {
            this.healthReport.channels.ob_updates.subscribed = true;
            this.healthReport.channels.ob_updates.lastAckAt = now;
          } else if (chName === "ticker") {
            this.healthReport.channels.ticker.subscribed = true;
            this.healthReport.channels.ticker.lastAckAt = now;
          } else if (chName?.startsWith("candlestick")) {
            this.healthReport.channels.candlestick.subscribed = true;
            this.healthReport.channels.candlestick.lastAckAt = now;
          } else if (chName === "mark_price") {
            this.healthReport.channels.mark_price.subscribed = true;
            this.healthReport.channels.mark_price.lastAckAt = now;
          }
        }

        this.emit("status_change", this.getHealthReport());
        return;
      }

      // Handle Trades Channel
      const msgType = msg.type || msg.channel;
      const msgSymbol = msg.sy || msg.symbol;

      if (msgType === "trades" || msgType === "all_trades") {
        if (msgSymbol && msgSymbol !== this.symbol) return;
        const trades = DeltaMessageNormalizer.normalizeTrade(msg);
        if (trades.length > 0) {
          this.healthReport.channels.trades.eventCount += trades.length;
          this.healthReport.channels.trades.lastEventAt = Date.now();
          this.emit("trades", trades);
        }
        return;
      }

      // Handle Order Book Channel (ob_updates: uses b, a, seq, cs, sy)
      if (msgType === "ob_updates" || msgType === "l2_updates") {
        if (msgSymbol && msgSymbol !== this.symbol) return;
        this.healthReport.channels.ob_updates.eventCount++;
        this.healthReport.channels.ob_updates.lastEventAt = Date.now();

        const action = msg.action || (msg.type === "snapshot" ? "snapshot" : "update");
        const bids = DeltaMessageNormalizer.normalizeOrderBookLevels(
          msg.b || msg.buy || msg.bids || []
        );
        const asks = DeltaMessageNormalizer.normalizeOrderBookLevels(
          msg.a || msg.sell || msg.asks || []
        );
        const sequence = Number(msg.seq ?? msg.sequence_no ?? msg.seq_no ?? msg.sequence ?? 0);
        const checksum = msg.cs ?? msg.checksum;

        if (action === "snapshot") {
          if (bids.length > 0 || asks.length > 0) {
            this.emit("order_book_snapshot", {
              symbol: msgSymbol || this.symbol,
              bids,
              asks,
              sequence,
              checksum,
              source: "WS_SNAPSHOT",
            });
          }
        } else {
          this.emit("order_book_update", {
            symbol: msgSymbol || this.symbol,
            bids,
            asks,
            sequence,
            checksum,
          });
        }
        return;
      }

      // Handle Ticker
      if (msgType === "ticker" || msgType === "v2/ticker") {
        if (msgSymbol && msgSymbol !== this.symbol) return;
        this.healthReport.channels.ticker.eventCount++;
        this.healthReport.channels.ticker.lastEventAt = Date.now();
        const ticker = DeltaMessageNormalizer.normalizeTicker(msg);
        if (ticker) {
          this.emit("ticker", ticker);
        }
        return;
      }

      // Handle Mark Price
      if (msgType === "mark_price") {
        if (msgSymbol && msgSymbol !== `MARK:${this.symbol}` && msgSymbol !== this.symbol) return;
        this.healthReport.channels.mark_price.eventCount++;
        this.healthReport.channels.mark_price.lastEventAt = Date.now();
        const price = parseFloat(msg.p || msg.price || msg.mark_price || "0");
        if (price > 0) {
          this.emit("mark_price", { symbol: this.symbol, price, timestamp: Date.now() });
        }
        return;
      }

      // Handle Candlesticks
      if (msgType?.startsWith("candlestick")) {
        if (msgSymbol && msgSymbol !== this.symbol) return;
        this.healthReport.channels.candlestick.eventCount++;
        this.healthReport.channels.candlestick.lastEventAt = Date.now();
        const candle = DeltaMessageNormalizer.normalizeCandle(msg);
        if (candle) {
          this.emit("candle", candle);
        }
        return;
      }

      // Handle System Status & Product Updates
      if (msgType === "system_status") {
        this.emit("system_status", msg);
      } else if (msgType === "product_updates") {
        this.emit("product_updates", msg);
      }
    } catch (err) {
      // Ignore parse errors on ping/pong or empty frames
    }
  }

  private startHeartbeat(): void {
    if (this.heartbeatInterval) clearInterval(this.heartbeatInterval);
    this.heartbeatInterval = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: "ping" }));
      }
    }, 25_000);
  }

  private scheduleReconnect(): void {
    if (this.isExplicitlyStopped) return;
    this.reconnectAttempts++;
    this.healthReport.reconnectAttempts = this.reconnectAttempts;

    // Exponential backoff with jitter (max 30s)
    const baseDelay = Math.min(30_000, 1000 * Math.pow(1.5, Math.min(this.reconnectAttempts, 8)));
    const jitter = Math.random() * 1000;
    const delay = baseDelay + jitter;

    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      if (!this.isExplicitlyStopped) {
        this.connectWs();
      }
    }, delay);
  }
}
