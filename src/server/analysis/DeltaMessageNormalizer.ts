/**
 * APEX PRIME — Delta Message Normalizer
 * Normalizes Delta Exchange India public WebSocket & REST messages
 */

import { ClassifiedTrade, AggressorSide, OrderBookLevel, MarketTicker, OHLCVBar } from "./types.ts";

export class DeltaMessageNormalizer {
  /**
   * Normalizes public trades (handles compact Delta messages, arrays, and single objects)
   * r = "t": Buyer is taker -> Aggressive BUY
   * r = "m": Buyer is maker (seller took liquidity) -> Aggressive SELL
   * missing/other: UNKNOWN (excluded from directional delta/CVD)
   */
  public static normalizeTrade(raw: any, receiveTimestamp = Date.now()): ClassifiedTrade[] {
    if (!raw) return [];

    // If payload contains an array of trades
    if (Array.isArray(raw)) {
      return raw.flatMap((item) => DeltaMessageNormalizer.normalizeTrade(item, receiveTimestamp));
    }

    // Handle nested payload / result
    if (raw.result && Array.isArray(raw.result)) {
      return raw.result.flatMap((item: any) =>
        DeltaMessageNormalizer.normalizeTrade(item, receiveTimestamp)
      );
    }

    // Single trade object
    const symbol = raw.sy || raw.symbol || "";
    if (!symbol) return [];

    const price = typeof raw.p === "string" ? parseFloat(raw.p) : parseFloat(raw.price || raw.p || "0");
    const size = typeof raw.s === "number" ? raw.s : parseFloat(raw.size || raw.s || "0");
    if (isNaN(price) || isNaN(size) || price <= 0 || size <= 0) return [];

    // Delta microsecond timestamp
    const rawTime = raw.t ?? raw.ts ?? raw.timestamp ?? Date.now() * 1000;
    const exchangeTimestamp = rawTime > 1e14 ? Math.floor(rawTime / 1000) : rawTime;

    // Aggressor role classification
    const role = raw.r ?? raw.role;
    let side: AggressorSide = "UNKNOWN";

    if (role === "t" || role === "buy" || raw.buyer_role === "taker") {
      side = "BUY";
    } else if (role === "m" || role === "sell" || raw.seller_role === "taker") {
      side = "SELL";
    }

    const tradeId = `${symbol}_${rawTime}_${price}_${size}_${side}_${Math.random().toString(36).substring(2, 6)}`;
    const notional = price * size;

    return [
      {
        id: tradeId,
        symbol,
        price,
        size,
        notional,
        side,
        exchangeTimestamp,
        receiveTimestamp,
        rawRole: role ? String(role) : undefined,
      },
    ];
  }

  /**
   * Normalizes Order Book snapshot or incremental update
   */
  public static normalizeOrderBookLevels(rawLevels: any): OrderBookLevel[] {
    if (!Array.isArray(rawLevels)) return [];
    const levels: OrderBookLevel[] = [];

    for (const item of rawLevels) {
      let price = 0;
      let size = 0;

      if (Array.isArray(item)) {
        price = parseFloat(item[0]);
        size = parseFloat(item[1]);
      } else if (item && typeof item === "object") {
        price = parseFloat(item.price ?? item.p ?? item.limit_price ?? 0);
        size = parseFloat(item.size ?? item.s ?? item.depth ?? 0);
      }

      if (!isNaN(price) && !isNaN(size) && price > 0 && size >= 0) {
        levels.push({ price, size });
      }
    }

    return levels;
  }

  /**
   * Normalizes Ticker message
   */
  public static normalizeTicker(raw: any, existing?: Partial<MarketTicker>): MarketTicker | null {
    if (!raw) return null;
    const symbol = raw.symbol || raw.sy || existing?.symbol || "";
    if (!symbol) return null;

    const markPrice =
      parseFloat(raw.mark_price ?? raw.markPrice ?? raw.mark ?? existing?.markPrice ?? "0") || 0;
    const lastPrice =
      parseFloat(raw.close ?? raw.last_price ?? raw.price ?? existing?.lastPrice ?? "0") || markPrice;
    const openPrice = parseFloat(raw.open ?? "0") || 0;
    const quotes = raw.quotes && typeof raw.quotes === "object" ? raw.quotes : {};
    const bidPrice =
      parseFloat(quotes.best_bid ?? raw.best_bid ?? raw.bid ?? raw.bid_price ?? existing?.bidPrice ?? "0") || 0;
    const askPrice =
      parseFloat(quotes.best_ask ?? raw.best_ask ?? raw.ask ?? raw.ask_price ?? existing?.askPrice ?? "0") || 0;
    const high24h =
      parseFloat(raw.high ?? raw.high24h ?? raw.high_24h ?? existing?.high24h ?? "0") || 0;
    const low24h =
      parseFloat(raw.low ?? raw.low24h ?? raw.low_24h ?? existing?.low24h ?? "0") || 0;
    const volume24h =
      parseFloat(raw.volume ?? raw.volume24h ?? raw.volume_24h ?? existing?.volume24h ?? "0") || 0;
    const priceChange24h =
      parseFloat(raw.change ?? raw.price_change ?? existing?.priceChange24h ?? "0") ||
      (openPrice > 0 && lastPrice > 0 ? lastPrice - openPrice : 0);

    let priceChangePercent24h =
      parseFloat(
        raw.ltp_change_24h ??
          raw.mark_change_24h ??
          raw.change_percent ??
          raw.percentage_change ??
          existing?.priceChangePercent24h ??
          "NaN"
      );
    if (isNaN(priceChangePercent24h)) {
      priceChangePercent24h =
        openPrice > 0 && lastPrice > 0 ? ((lastPrice - openPrice) / openPrice) * 100 : 0;
    }

    const openInterest =
      raw.oi_contracts !== undefined
        ? parseFloat(raw.oi_contracts)
        : raw.open_interest !== undefined
        ? parseFloat(raw.open_interest)
        : raw.oi !== undefined
        ? parseFloat(raw.oi)
        : existing?.openInterest;
    const fundingRate =
      raw.funding_rate !== undefined
        ? parseFloat(raw.funding_rate)
        : existing?.fundingRate;

    return {
      symbol,
      markPrice: markPrice || lastPrice,
      lastPrice: lastPrice || markPrice,
      bidPrice,
      askPrice,
      high24h,
      low24h,
      volume24h,
      priceChange24h,
      priceChangePercent24h,
      openInterest,
      fundingRate,
      nextFundingTimestamp: raw.next_funding_realization_time
        ? Math.floor(raw.next_funding_realization_time / 1000)
        : existing?.nextFundingTimestamp,
      updatedAt: Date.now(),
    };
  }

  /**
   * Normalizes candlestick bar (either from REST history or WS candle channel)
   * Supports Delta WS compact format: { cst (microseconds), o, h, l, c, v, sy, type: "candlestick_1m" }
   */
  public static normalizeCandle(raw: any): OHLCVBar | null {
    if (!raw) return null;
    let time = 0;
    let open = 0;
    let high = 0;
    let low = 0;
    let close = 0;
    let volume = 0;

    if (Array.isArray(raw)) {
      // Delta REST history candles format: [time, open, high, low, close, volume]
      time = typeof raw[0] === "number" ? raw[0] : parseInt(raw[0], 10);
      open = parseFloat(raw[1]);
      high = parseFloat(raw[2]);
      low = parseFloat(raw[3]);
      close = parseFloat(raw[4]);
      volume = parseFloat(raw[5] ?? 0);
    } else if (typeof raw === "object") {
      const rawTimeVal =
        raw.cst ??
        raw.candle_start_time ??
        raw.time ??
        raw.t ??
        raw.timestamp ??
        raw.ts ??
        0;
      time = typeof rawTimeVal === "number" ? rawTimeVal : parseFloat(String(rawTimeVal));
      open = parseFloat(raw.open ?? raw.o ?? 0);
      high = parseFloat(raw.high ?? raw.h ?? 0);
      low = parseFloat(raw.low ?? raw.l ?? 0);
      close = parseFloat(raw.close ?? raw.c ?? 0);
      volume = parseFloat(raw.volume ?? raw.v ?? raw.size ?? 0);
    }

    if (time > 1e14) {
      // Microseconds (Delta WS cst/ts) -> convert to seconds for Lightweight Charts
      time = Math.floor(time / 1_000_000);
    } else if (time > 1e11) {
      // Milliseconds -> convert to seconds for Lightweight Charts
      time = Math.floor(time / 1000);
    }

    if (isNaN(time) || time <= 0 || isNaN(open) || isNaN(close) || open <= 0 || close <= 0) {
      return null;
    }

    return {
      time,
      open,
      high: Math.max(open, high, low, close),
      low: Math.min(open, high, low, close),
      close,
      volume: isNaN(volume) ? 0 : volume,
    };
  }
}
