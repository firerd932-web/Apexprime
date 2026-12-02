/**
 * APEX PRIME — Delta Native Chart Component
 * Lightweight Charts v5 with Delta public OHLCV candles, EMA20/50/200, and APEX SL/TP reference lines
 */

import React, { useEffect, useRef } from "react";
import {
  createChart,
  IChartApi,
  ISeriesApi,
  CandlestickData,
  LineData,
  HistogramData,
  Time,
  ColorType,
  LineStyle,
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
} from "lightweight-charts";
import { OHLCVBar, PaperPosition } from "../server/analysis/types.ts";
import { calculateEMA } from "../server/analysis/math.ts";

interface DeltaNativeChartProps {
  candles: OHLCVBar[];
  symbol: string;
  tickSize?: string;
  latestPrice: number;
  position?: PaperPosition;
  height?: number;
}

function resolvePriceFormat(
  tickSize?: string,
  refPrice?: number
): { precision: number; minMove: number } {
  if (tickSize) {
    const minMove = parseFloat(tickSize);
    if (!isNaN(minMove) && minMove > 0) {
      const trimmed = tickSize.includes(".") ? tickSize.replace(/0+$/, "") : tickSize;
      const dotIdx = trimmed.indexOf(".");
      const precision = dotIdx >= 0 ? Math.min(8, Math.max(1, trimmed.length - dotIdx - 1)) : 0;
      return { precision, minMove };
    }
  }
  if (refPrice && refPrice > 0) {
    if (refPrice < 0.01) return { precision: 6, minMove: 0.000001 };
    if (refPrice < 1) return { precision: 4, minMove: 0.0001 };
    if (refPrice < 10) return { precision: 3, minMove: 0.001 };
  }
  return { precision: 2, minMove: 0.01 };
}

export const DeltaNativeChart: React.FC<DeltaNativeChartProps> = ({
  candles,
  symbol,
  tickSize,
  latestPrice,
  position,
  height = 290,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const ema20SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const ema50SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const ema200SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);

  // Price lines references
  const entryLineRef = useRef<any>(null);
  const slLineRef = useRef<any>(null);
  const tp1LineRef = useRef<any>(null);
  const tp2LineRef = useRef<any>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    // Create lightweight-chart instance
    const chart = createChart(containerRef.current, {
      width: containerRef.current.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: "#050806" },
        textColor: "#8AA897",
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 10,
      },
      grid: {
        vertLines: { color: "#0D1711" },
        horzLines: { color: "#0D1711" },
      },
      crosshair: {
        vertLine: { color: "#20F58A", width: 1, style: LineStyle.Dashed },
        horzLine: { color: "#20F58A", width: 1, style: LineStyle.Dashed },
      },
      timeScale: {
        borderColor: "#193526",
        timeVisible: true,
        secondsVisible: false,
      },
      rightPriceScale: {
        borderColor: "#193526",
        autoScale: true,
      },
    });

    // 1. Candlestick series (Lightweight Charts v5)
    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#20F58A",
      downColor: "#F05252",
      borderVisible: false,
      wickUpColor: "#20F58A",
      wickDownColor: "#F05252",
    });

    // 2. Volume histogram series
    const volumeSeries = chart.addSeries(HistogramSeries, {
      color: "#193526",
      priceFormat: { type: "volume" },
      priceScaleId: "", // Overlay on separate internal scale
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.8, bottom: 0 },
    });

    // 3. EMA lines
    const ema20Series = chart.addSeries(LineSeries, {
      color: "#20F58A",
      lineWidth: 1,
      title: "EMA20",
    });

    const ema50Series = chart.addSeries(LineSeries, {
      color: "#38BDF8",
      lineWidth: 1,
      title: "EMA50",
    });

    const ema200Series = chart.addSeries(LineSeries, {
      color: "#F59E0B",
      lineWidth: 1,
      title: "EMA200",
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    ema20SeriesRef.current = ema20Series;
    ema50SeriesRef.current = ema50Series;
    ema200SeriesRef.current = ema200Series;

    // Handle responsive resize
    const handleResize = () => {
      if (containerRef.current && chartRef.current) {
        chartRef.current.applyOptions({ width: containerRef.current.clientWidth });
      }
    };
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      chart.remove();
      chartRef.current = null;
    };
  }, [height]);

  // Track last loaded symbol and bar state for incremental live updates
  const lastSymbolRef = useRef<string>("");
  const lastBarTimeRef = useRef<number>(0);
  const firstBarTimeRef = useRef<number>(0);
  const barCountRef = useRef<number>(0);

  // Update candles and indicators
  useEffect(() => {
    if (!candleSeriesRef.current || !volumeSeriesRef.current || candles.length === 0) return;

    // Sort & deduplicate ascending timestamps safely
    const sorted = [...candles].sort((a, b) => a.time - b.time);
    const chartCandles: CandlestickData[] = [];
    const volumeBars: HistogramData[] = [];
    const closePrices: number[] = [];
    const seenTimes = new Set<number>();

    for (const b of sorted) {
      if (seenTimes.has(b.time)) continue;
      seenTimes.add(b.time);

      chartCandles.push({
        time: b.time as Time,
        open: b.open,
        high: b.high,
        low: b.low,
        close: b.close,
      });

      volumeBars.push({
        time: b.time as Time,
        value: b.volume,
        color: b.close >= b.open ? "rgba(32, 245, 138, 0.25)" : "rgba(240, 82, 82, 0.25)",
      });

      closePrices.push(b.close);
    }

    if (chartCandles.length === 0) return;

    // Apply symbol-accurate price precision (fixes flat 2-decimal axis on sub-dollar coins like FILUSD)
    const fmt = resolvePriceFormat(tickSize, latestPrice || chartCandles[chartCandles.length - 1].close);
    const priceFormatOpt = { type: "price" as const, precision: fmt.precision, minMove: fmt.minMove };
    candleSeriesRef.current.applyOptions({ priceFormat: priceFormatOpt });
    ema20SeriesRef.current?.applyOptions({ priceFormat: priceFormatOpt });
    ema50SeriesRef.current?.applyOptions({ priceFormat: priceFormatOpt });
    ema200SeriesRef.current?.applyOptions({ priceFormat: priceFormatOpt });

    const firstTime = chartCandles[0].time as number;
    const lastCandle = chartCandles[chartCandles.length - 1];
    const lastVolume = volumeBars[volumeBars.length - 1];
    const lastTime = lastCandle.time as number;

    const isSameStream =
      lastSymbolRef.current === symbol &&
      firstBarTimeRef.current === firstTime &&
      barCountRef.current > 0 &&
      (chartCandles.length === barCountRef.current || chartCandles.length === barCountRef.current + 1) &&
      lastTime >= lastBarTimeRef.current;

    if (isSameStream) {
      // Smooth incremental live update on the forming/new candle without chart jump
      candleSeriesRef.current.update(lastCandle);
      volumeSeriesRef.current.update(lastVolume);
    } else {
      candleSeriesRef.current.setData(chartCandles);
      volumeSeriesRef.current.setData(volumeBars);
    }

    lastSymbolRef.current = symbol;
    firstBarTimeRef.current = firstTime;
    lastBarTimeRef.current = lastTime;
    barCountRef.current = chartCandles.length;

    // Calculate & set EMAs (clear if insufficient bars on symbol switch)
    if (ema20SeriesRef.current) {
      if (closePrices.length >= 20) {
        const ema20 = calculateEMA(closePrices, 20);
        const ema20Data: LineData[] = [];
        chartCandles.forEach((c, idx) => {
          if (!isNaN(ema20[idx])) {
            ema20Data.push({ time: c.time, value: ema20[idx] });
          }
        });
        ema20SeriesRef.current.setData(ema20Data);
      } else {
        ema20SeriesRef.current.setData([]);
      }
    }

    if (ema50SeriesRef.current) {
      if (closePrices.length >= 50) {
        const ema50 = calculateEMA(closePrices, 50);
        const ema50Data: LineData[] = [];
        chartCandles.forEach((c, idx) => {
          if (!isNaN(ema50[idx])) {
            ema50Data.push({ time: c.time, value: ema50[idx] });
          }
        });
        ema50SeriesRef.current.setData(ema50Data);
      } else {
        ema50SeriesRef.current.setData([]);
      }
    }

    if (ema200SeriesRef.current) {
      if (closePrices.length >= 200) {
        const ema200 = calculateEMA(closePrices, 200);
        const ema200Data: LineData[] = [];
        chartCandles.forEach((c, idx) => {
          if (!isNaN(ema200[idx])) {
            ema200Data.push({ time: c.time, value: ema200[idx] });
          }
        });
        ema200SeriesRef.current.setData(ema200Data);
      } else {
        ema200SeriesRef.current.setData([]);
      }
    }
  }, [candles, symbol, tickSize]);

  // Also reflect instant latestPrice ticks on the active forming candle
  useEffect(() => {
    if (!candleSeriesRef.current || candles.length === 0 || latestPrice <= 0) return;
    const last = candles[candles.length - 1];
    if (!last || last.time !== lastBarTimeRef.current) return;
    candleSeriesRef.current.update({
      time: last.time as Time,
      open: last.open,
      high: Math.max(last.high, latestPrice),
      low: Math.min(last.low, latestPrice),
      close: latestPrice,
    });
  }, [latestPrice, candles]);

  // Update APEX Entry / SL / TP reference price lines
  useEffect(() => {
    const candleSeries = candleSeriesRef.current;
    if (!candleSeries) return;

    // Clear previous lines
    if (entryLineRef.current) {
      candleSeries.removePriceLine(entryLineRef.current);
      entryLineRef.current = null;
    }
    if (slLineRef.current) {
      candleSeries.removePriceLine(slLineRef.current);
      slLineRef.current = null;
    }
    if (tp1LineRef.current) {
      candleSeries.removePriceLine(tp1LineRef.current);
      tp1LineRef.current = null;
    }
    if (tp2LineRef.current) {
      candleSeries.removePriceLine(tp2LineRef.current);
      tp2LineRef.current = null;
    }

    if (!position) return;

    // Entry line
    entryLineRef.current = candleSeries.createPriceLine({
      price: position.entryPrice,
      color: "#38BDF8",
      lineWidth: 1,
      lineStyle: LineStyle.Solid,
      axisLabelVisible: true,
      title: `ENTRY (${position.direction})`,
    });

    // SL line
    if (position.entryPlan?.stopLoss) {
      slLineRef.current = candleSeries.createPriceLine({
        price: position.entryPlan.stopLoss,
        color: "#F05252",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "SL (ALERT ONLY)",
      });
    }

    // TP1 line
    if (position.entryPlan?.takeProfit1) {
      tp1LineRef.current = candleSeries.createPriceLine({
        price: position.entryPlan.takeProfit1,
        color: "#20F58A",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "TP1 (1.5R)",
      });
    }

    // TP2 line
    if (position.entryPlan?.takeProfit2) {
      tp2LineRef.current = candleSeries.createPriceLine({
        price: position.entryPlan.takeProfit2,
        color: "#10B981",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "TP2 (2.5R)",
      });
    }
  }, [position]);

  return (
    <div className="relative w-full bg-[#050806]/90 overflow-hidden">
      {/* Legend & Active indicators */}
      <div className="absolute top-2 left-3 z-10 flex items-center gap-2 pointer-events-none text-[10px] font-mono">
        <span className="text-[#D9FBE7] font-semibold">{symbol}</span>
        <span className="flex items-center gap-1 text-[#20F58A]">
          <span className="w-1.5 h-0.5 bg-[#20F58A]" /> EMA20
        </span>
        <span className="flex items-center gap-1 text-[#38BDF8]">
          <span className="w-1.5 h-0.5 bg-[#38BDF8]" /> EMA50
        </span>
        <span className="flex items-center gap-1 text-[#F59E0B]">
          <span className="w-1.5 h-0.5 bg-[#F59E0B]" /> EMA200
        </span>
      </div>

      <div ref={containerRef} className="w-full" style={{ height: `${height}px` }} />
    </div>
  );
};
