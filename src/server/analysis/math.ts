/**
 * APEX PRIME — Math and Financial Formula Helpers
 */

import { OHLCVBar, DeltaProduct } from "./types.ts";

/**
 * Rounds a price to the exchange tick size
 */
export function roundToTickSize(price: number, tickSizeStr: string | number): number {
  const tickSize = typeof tickSizeStr === "string" ? parseFloat(tickSizeStr) : tickSizeStr;
  if (!tickSize || isNaN(tickSize) || tickSize <= 0) return price;
  const precision = Math.max(0, -Math.floor(Math.log10(tickSize)));
  const rounded = Math.round(price / tickSize) * tickSize;
  return parseFloat(rounded.toFixed(precision));
}

/**
 * Calculates Simple Moving Average
 */
export function calculateSMA(values: number[], period: number): number[] {
  const sma: number[] = [];
  for (let i = 0; i < values.length; i++) {
    if (i < period - 1) {
      sma.push(NaN);
      continue;
    }
    const sum = values.slice(i - period + 1, i + 1).reduce((acc, v) => acc + v, 0);
    sma.push(sum / period);
  }
  return sma;
}

/**
 * Calculates Exponential Moving Average
 */
export function calculateEMA(values: number[], period: number): number[] {
  const ema: number[] = [];
  const k = 2 / (period + 1);
  let prevEma: number | null = null;

  for (let i = 0; i < values.length; i++) {
    const val = values[i];
    if (i < period - 1) {
      ema.push(NaN);
      continue;
    }
    if (prevEma === null) {
      // First EMA is SMA
      const initialSum = values.slice(i - period + 1, i + 1).reduce((acc, v) => acc + v, 0);
      prevEma = initialSum / period;
      ema.push(prevEma);
    } else {
      prevEma = val * k + prevEma * (1 - k);
      ema.push(prevEma);
    }
  }
  return ema;
}

/**
 * Calculates Average True Range (ATR)
 */
export function calculateATR(bars: OHLCVBar[], period: number = 14): number[] {
  if (bars.length === 0) return [];
  const tr: number[] = [];

  for (let i = 0; i < bars.length; i++) {
    if (i === 0) {
      tr.push(bars[i].high - bars[i].low);
    } else {
      const highLow = bars[i].high - bars[i].low;
      const highClosePrev = Math.abs(bars[i].high - bars[i - 1].close);
      const lowClosePrev = Math.abs(bars[i].low - bars[i - 1].close);
      tr.push(Math.max(highLow, highClosePrev, lowClosePrev));
    }
  }

  // Wilder's smoothing for ATR
  const atr: number[] = [];
  let prevAtr = 0;
  for (let i = 0; i < tr.length; i++) {
    if (i < period - 1) {
      atr.push(NaN);
      continue;
    }
    if (i === period - 1) {
      const sum = tr.slice(0, period).reduce((acc, v) => acc + v, 0);
      prevAtr = sum / period;
      atr.push(prevAtr);
    } else {
      prevAtr = (prevAtr * (period - 1) + tr[i]) / period;
      atr.push(prevAtr);
    }
  }
  return atr;
}

/**
 * Calculates linear regression slope of CVD points over time
 */
export function calculateCvDSlope(points: { time: number; cvd: number }[]): number {
  if (points.length < 2) return 0;
  const n = points.length;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumX2 = 0;

  const t0 = points[0].time; // normalize time
  for (const pt of points) {
    const x = (pt.time - t0) / 1000; // seconds
    const y = pt.cvd;
    sumX += x;
    sumY += y;
    sumXY += x * y;
    sumX2 += x * x;
  }

  const denominator = n * sumX2 - sumX * sumX;
  if (Math.abs(denominator) < 1e-9) return 0;
  const slope = (n * sumXY - sumX * sumY) / denominator;
  return slope;
}

/**
 * Validates whether a product's contract mechanics are supported in paper execution
 */
export function validateProductPaperSupport(product: Partial<DeltaProduct>): {
  isSupported: boolean;
  reason?: string;
} {
  if (product.state !== "live") {
    return { isSupported: false, reason: `Product state is '${product.state}' (not live)` };
  }
  if (product.trading_status !== "operational") {
    return {
      isSupported: false,
      reason: `Product trading status is '${product.trading_status}' (not operational)`,
    };
  }

  const contractType = product.contract_type?.toLowerCase() || "";
  // We fully support linear and inverse perpetual futures & futures
  if (
    contractType === "perpetual_futures" ||
    contractType === "futures" ||
    contractType === "perpetual"
  ) {
    if (product.is_quanto) {
      return {
        isSupported: false,
        reason: "Quanto contract payout model is not verified for this release",
      };
    }
    return { isSupported: true };
  }

  // Options and other derivative structures
  if (contractType.includes("option") || contractType.includes("swap") || contractType.includes("move")) {
    return {
      isSupported: false,
      reason: `Derivative type '${contractType}' requires specialized Black-Scholes Greeks settlement math (DATA ONLY)`,
    };
  }

  return {
    isSupported: false,
    reason: `Contract type '${contractType || "unknown"}' not validated for paper execution`,
  };
}

/**
 * Calculates Notional Value for a product
 */
export function calculateNotional(
  product: DeltaProduct,
  quantity: number,
  price: number
): number {
  const contractVal = parseFloat(product.contract_value || "1") || 1;
  const contractType = product.contract_type?.toLowerCase() || "";

  // Linear futures: contracts * contract_value * price
  if (contractType.includes("perpetual") || contractType.includes("futures")) {
    // Check if inverse: inverse futures quote in USD but settle in coin (e.g. BTC)
    const settlingAsset = product.settling_asset?.symbol?.toUpperCase();
    const quotingAsset = product.quoting_asset?.symbol?.toUpperCase();
    const underlyingAsset = product.underlying_asset?.symbol?.toUpperCase();

    if (settlingAsset === underlyingAsset && quotingAsset === "USD") {
      // Inverse: 1 contract = contract_value USD, notional in coin = (quantity * contract_value) / price
      // For USD equivalent notional:
      return quantity * contractVal;
    }
    // Linear (settled in USDT or INR):
    return quantity * contractVal * price;
  }

  return quantity * contractVal * price;
}

/**
 * Calculates simulated trading fees
 */
export function calculateSimulatedFee(
  product: DeltaProduct,
  quantity: number,
  price: number,
  isTaker: boolean = true
): number {
  const feeRate = parseFloat(
    isTaker ? product.taker_commission_rate : product.maker_commission_rate
  ) || 0.0005; // 0.05% default if omitted
  const notional = calculateNotional(product, quantity, price);
  return notional * feeRate;
}

/**
 * Calculates Gross and Net PnL for a position
 */
export function calculatePositionPnl(
  product: DeltaProduct,
  direction: "LONG" | "SHORT",
  quantity: number,
  entryPrice: number,
  currentPrice: number,
  totalFees: number = 0
): {
  grossPnl: number;
  netPnl: number;
  pnlPercent: number;
} {
  const contractVal = parseFloat(product.contract_value || "1") || 1;
  const isLong = direction === "LONG";
  const contractType = product.contract_type?.toLowerCase() || "";
  const settlingAsset = product.settling_asset?.symbol?.toUpperCase();
  const quotingAsset = product.quoting_asset?.symbol?.toUpperCase();
  const underlyingAsset = product.underlying_asset?.symbol?.toUpperCase();

  let grossPnl = 0;

  if (settlingAsset === underlyingAsset && quotingAsset === "USD") {
    // Inverse contracts (e.g. BTC settled inverse):
    // PnL in coin = contracts * contract_value * (1/entry - 1/exit) * (isLong ? 1 : -1)
    if (entryPrice > 0 && currentPrice > 0) {
      grossPnl =
        quantity *
        contractVal *
        (1 / entryPrice - 1 / currentPrice) *
        (isLong ? 1 : -1) *
        currentPrice; // Convert to USD/quote
    }
  } else {
    // Linear contracts:
    // PnL = quantity * contract_value * (exit - entry) * (isLong ? 1 : -1)
    const priceDiff = currentPrice - entryPrice;
    grossPnl = quantity * contractVal * priceDiff * (isLong ? 1 : -1);
  }

  const netPnl = grossPnl - totalFees;
  const initialNotional = calculateNotional(product, quantity, entryPrice);
  const pnlPercent = initialNotional > 0 ? (netPnl / initialNotional) * 100 : 0;

  return { grossPnl, netPnl, pnlPercent };
}
