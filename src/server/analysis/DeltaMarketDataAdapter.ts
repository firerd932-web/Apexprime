/**
 * APEX PRIME — Delta Market Data Adapter
 * Pure public Delta Exchange India REST API client (No API keys required)
 */

import { DeltaProduct, OHLCVBar, OrderBookLevel, MarketTicker } from "./types.ts";
import { DeltaMessageNormalizer } from "./DeltaMessageNormalizer.ts";
import { validateProductPaperSupport } from "./math.ts";

export class DeltaMarketDataAdapter {
  private static readonly REST_BASE = "https://api.india.delta.exchange";
  private static cachedProducts: DeltaProduct[] = [];
  private static lastProductsFetch = 0;

  private static getHeaders(): Record<string, string> {
    return {
      Accept: "application/json",
      "User-Agent": "APEX-Paper-Trading-App/1.0",
    };
  }

  /**
   * Fetches the complete paginated product catalogue from Delta India
   * Uses meta.after cursor with robust loop protection (Section 4B)
   */
  public static async fetchAllProducts(forceRefresh = false): Promise<DeltaProduct[]> {
    const now = Date.now();
    // Cache for 2 minutes unless forced
    if (!forceRefresh && this.cachedProducts.length > 0 && now - this.lastProductsFetch < 120_000) {
      return this.cachedProducts;
    }

    let after: string | undefined = undefined;
    const allProducts: DeltaProduct[] = [];
    const seenCursors = new Set<string>();

    try {
      do {
        const url = new URL(`${this.REST_BASE}/v2/products`);
        url.searchParams.set("page_size", "100");
        if (after) {
          if (seenCursors.has(after)) {
            // Loop protection
            break;
          }
          seenCursors.add(after);
          url.searchParams.set("after", after);
        }

        const res = await fetch(url.toString(), {
          headers: this.getHeaders(),
        });

        if (!res.ok) {
          throw new Error(`Products API HTTP ${res.status}`);
        }

        const json = await res.json();
        if (!json.success || !Array.isArray(json.result)) {
          break;
        }

        for (const raw of json.result) {
          const support = validateProductPaperSupport(raw);
          allProducts.push({
            id: raw.id,
            symbol: raw.symbol,
            underlying_asset: raw.underlying_asset || { symbol: raw.symbol },
            quoting_asset: raw.quoting_asset || { symbol: "USD" },
            settling_asset: raw.settling_asset || { symbol: "USDT" },
            contract_type: raw.contract_type || "perpetual_futures",
            contract_value: String(raw.contract_value ?? "1"),
            contract_unit_currency: raw.contract_unit_currency,
            tick_size: String(raw.tick_size ?? "0.1"),
            minimum_order_size: parseFloat(raw.minimum_order_size ?? "1") || 1,
            position_size_limit: raw.position_size_limit ? parseFloat(raw.position_size_limit) : undefined,
            maker_commission_rate: String(raw.maker_commission_rate ?? "0.0002"),
            taker_commission_rate: String(raw.taker_commission_rate ?? "0.0005"),
            state: raw.state || "live",
            trading_status: raw.trading_status || "operational",
            notional_type: raw.notional_type,
            is_quanto: Boolean(raw.is_quanto),
            expiry_date: raw.expiry_date,
            strike_price: raw.strike_price,
            option_type: raw.option_type,
            isPaperSupported: support.isSupported,
            unsupportedReason: support.reason,
          });
        }

        after = json.meta?.after || undefined;
      } while (after && allProducts.length < 2000);

      if (allProducts.length > 0) {
        this.cachedProducts = allProducts;
        this.lastProductsFetch = now;
      }
    } catch (err) {
      console.error("[DeltaMarketDataAdapter] Products fetch error:", err);
      if (this.cachedProducts.length === 0) {
        // Fallback baseline contracts if offline or API unreachable
        return this.getDefaultProducts();
      }
    }

    return this.cachedProducts.length > 0 ? this.cachedProducts : this.getDefaultProducts();
  }

  /**
   * Fetches historical OHLCV candles
   * resolution e.g. "1m", "5m", "15m", "1h", "1d"
   */
  public static async fetchHistoricalCandles(
    symbol: string,
    resolution: string = "1m",
    limit: number = 100
  ): Promise<OHLCVBar[]> {
    try {
      const nowSec = Math.floor(Date.now() / 1000);
      // Map resolution to seconds to compute start time
      const resSecMap: Record<string, number> = {
        "1m": 60,
        "3m": 180,
        "5m": 300,
        "15m": 900,
        "30m": 1800,
        "1h": 3600,
        "2h": 7200,
        "4h": 14400,
        "6h": 21600,
        "12h": 43200,
        "1d": 86400,
        "1w": 604800,
      };
      const barDuration = resSecMap[resolution] || 60;
      const startSec = nowSec - barDuration * (limit + 5);

      const url = new URL(`${this.REST_BASE}/v2/history/candles`);
      url.searchParams.set("symbol", symbol);
      url.searchParams.set("resolution", resolution);
      url.searchParams.set("start", String(startSec));
      url.searchParams.set("end", String(nowSec));

      const res = await fetch(url.toString(), {
        headers: this.getHeaders(),
      });

      if (!res.ok) {
        throw new Error(`Candles HTTP ${res.status}`);
      }

      const json = await res.json();
      const rawBars = json.result || json;

      if (!Array.isArray(rawBars)) {
        return [];
      }

      const bars: OHLCVBar[] = [];
      for (const item of rawBars) {
        const bar = DeltaMessageNormalizer.normalizeCandle(item);
        if (bar) {
          bars.push(bar);
        }
      }

      // Sort by time ascending
      bars.sort((a, b) => a.time - b.time);
      return bars.slice(-limit);
    } catch (err) {
      console.warn(`[DeltaMarketDataAdapter] Historical candles error for ${symbol}:`, err);
      return [];
    }
  }

  /**
   * Fetches public L2 order book snapshot via REST
   */
  public static async fetchOrderBookSnapshot(
    symbol: string
  ): Promise<{ bids: OrderBookLevel[]; asks: OrderBookLevel[] }> {
    try {
      const url = `${this.REST_BASE}/v2/l2orderbook/${symbol}`;
      const res = await fetch(url, { headers: this.getHeaders() });
      if (!res.ok) throw new Error(`L2 REST HTTP ${res.status}`);
      const json = await res.json();
      const result = json.result || json;

      const bids = DeltaMessageNormalizer.normalizeOrderBookLevels(result.buy || result.bids || []);
      const asks = DeltaMessageNormalizer.normalizeOrderBookLevels(result.sell || result.asks || []);

      return { bids, asks };
    } catch (err) {
      console.warn(`[DeltaMarketDataAdapter] L2 snapshot error for ${symbol}:`, err);
      return { bids: [], asks: [] };
    }
  }

  /**
   * Fetches recent public trades via REST
   */
  public static async fetchRecentTrades(symbol: string): Promise<any[]> {
    try {
      const url = `${this.REST_BASE}/v2/trades/${symbol}`;
      const res = await fetch(url, { headers: this.getHeaders() });
      if (!res.ok) throw new Error(`Trades REST HTTP ${res.status}`);
      const json = await res.json();
      return json.result || [];
    } catch (err) {
      console.warn(`[DeltaMarketDataAdapter] Recent trades error for ${symbol}:`, err);
      return [];
    }
  }

  /**
   * Fetches 24h ticker via REST
   */
  public static async fetchTicker(symbol: string): Promise<MarketTicker | null> {
    try {
      const url = `${this.REST_BASE}/v2/tickers/${symbol}`;
      const res = await fetch(url, { headers: this.getHeaders() });
      if (!res.ok) throw new Error(`Ticker REST HTTP ${res.status}`);
      const json = await res.json();
      return DeltaMessageNormalizer.normalizeTicker(json.result || json);
    } catch {
      return null;
    }
  }

  private static getDefaultProducts(): DeltaProduct[] {
    return [
      {
        id: 1,
        symbol: "BTCUSD",
        underlying_asset: { symbol: "BTC", name: "Bitcoin" },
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
      },
      {
        id: 2,
        symbol: "ETHUSD",
        underlying_asset: { symbol: "ETH", name: "Ethereum" },
        quoting_asset: { symbol: "USD" },
        settling_asset: { symbol: "USDT" },
        contract_type: "perpetual_futures",
        contract_value: "0.01",
        tick_size: "0.05",
        minimum_order_size: 1,
        maker_commission_rate: "0.0002",
        taker_commission_rate: "0.0005",
        state: "live",
        trading_status: "operational",
        isPaperSupported: true,
      },
      {
        id: 3,
        symbol: "SOLUSD",
        underlying_asset: { symbol: "SOL", name: "Solana" },
        quoting_asset: { symbol: "USD" },
        settling_asset: { symbol: "USDT" },
        contract_type: "perpetual_futures",
        contract_value: "0.1",
        tick_size: "0.01",
        minimum_order_size: 1,
        maker_commission_rate: "0.0002",
        taker_commission_rate: "0.0005",
        state: "live",
        trading_status: "operational",
        isPaperSupported: true,
      },
      {
        id: 4,
        symbol: "XRPUSD",
        underlying_asset: { symbol: "XRP", name: "Ripple" },
        quoting_asset: { symbol: "USD" },
        settling_asset: { symbol: "USDT" },
        contract_type: "perpetual_futures",
        contract_value: "1",
        tick_size: "0.0001",
        minimum_order_size: 1,
        maker_commission_rate: "0.0002",
        taker_commission_rate: "0.0005",
        state: "live",
        trading_status: "operational",
        isPaperSupported: true,
      },
    ];
  }
}
