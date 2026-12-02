/**
 * APEX PRIME — Chart Panel Component
 * Wraps Delta Native Chart and TradingView tabs with ticker strip
 */

import React from "react";
import { DeltaNativeChart } from "./DeltaNativeChart.tsx";
import { TradingViewWidget } from "./TradingViewWidget.tsx";
import { OHLCVBar, MarketTicker, PaperPosition } from "../server/analysis/types.ts";

interface ChartPanelProps {
  mode: "native" | "tradingview";
  onModeChange: (mode: "native" | "tradingview") => void;
  candles: OHLCVBar[];
  symbol: string;
  tickSize?: string;
  timeframe: string;
  ticker: MarketTicker | null;
  latestPrice: number;
  position?: PaperPosition;
}

function formatMarketPrice(price: number, tickSize?: string): string {
  if (!price || isNaN(price)) return "0";
  let maxDecimals = 2;
  if (tickSize) {
    const trimmed = tickSize.includes(".") ? tickSize.replace(/0+$/, "") : tickSize;
    const dotIdx = trimmed.indexOf(".");
    if (dotIdx >= 0) {
      maxDecimals = Math.min(6, Math.max(2, trimmed.length - dotIdx - 1));
    }
  } else if (price < 0.01) {
    maxDecimals = 6;
  } else if (price < 1) {
    maxDecimals = 4;
  } else if (price < 10) {
    maxDecimals = 3;
  }
  return price.toLocaleString(undefined, {
    minimumFractionDigits: price < 10 ? maxDecimals : 0,
    maximumFractionDigits: maxDecimals,
  });
}

export const ChartPanel: React.FC<ChartPanelProps> = ({
  mode,
  onModeChange,
  candles,
  symbol,
  tickSize,
  timeframe,
  ticker,
  latestPrice,
  position,
}) => {
  const priceChange = ticker?.priceChangePercent24h ?? 0;
  const isPositive = priceChange >= 0;
  const displayPrice = latestPrice || ticker?.lastPrice || 0;

  return (
    <div className="live-market-glow-box rounded-2xl overflow-hidden flex flex-col">
      {/* Live Market Header & Ticker Strip */}
      <div className="flex items-center justify-between px-3 py-2 bg-[#060E09]/75 border-b border-[#20F58A]/20 text-[10px] font-mono">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#20F58A] shadow-[0_0_8px_#20F58A] animate-pulse" />
          <span className="text-[#D9FBE7] font-bold text-xs font-mono-numbers">
            ${formatMarketPrice(displayPrice, tickSize)}
          </span>
          <span
            className={`font-semibold px-1.5 py-0.5 rounded-full text-[9px] ${
              isPositive
                ? "bg-[#20F58A]/15 text-[#20F58A]"
                : "bg-[#F05252]/15 text-[#F05252]"
            }`}
          >
            {isPositive ? "+" : ""}
            {priceChange.toFixed(2)}%
          </span>
        </div>

        <div className="flex items-center gap-2 text-[#8AA897] text-[9.5px]">
          <span>
            H:{" "}
            <strong className="text-[#D9FBE7] font-mono-numbers">
              ${formatMarketPrice(ticker?.high24h || 0, tickSize)}
            </strong>
          </span>
          <span>
            L:{" "}
            <strong className="text-[#D9FBE7] font-mono-numbers">
              ${formatMarketPrice(ticker?.low24h || 0, tickSize)}
            </strong>
          </span>
        </div>
      </div>

      {/* Chart View Toggle Tabs */}
      <div className="flex items-center justify-between px-2.5 py-1.5 bg-[#07100B]/75 border-b border-[#20F58A]/15 text-[10px]">
        <div className="flex items-center gap-1 font-mono glass-tile p-0.5 rounded-xl">
          <button
            onClick={() => onModeChange("native")}
            className={`px-2.5 py-1 rounded-lg transition-all ${
              mode === "native"
                ? "bg-[#20F58A]/20 text-[#20F58A] font-bold border border-[#20F58A]/40 shadow-[0_0_8px_rgba(32,245,138,0.15)]"
                : "text-[#8AA897] hover:text-[#D9FBE7]"
            }`}
          >
            Delta Live Chart
          </button>
          <button
            onClick={() => onModeChange("tradingview")}
            className={`px-2.5 py-1 rounded-lg transition-all ${
              mode === "tradingview"
                ? "bg-[#20F58A]/20 text-[#20F58A] font-bold border border-[#20F58A]/40 shadow-[0_0_8px_rgba(32,245,138,0.15)]"
                : "text-[#8AA897] hover:text-[#D9FBE7]"
            }`}
          >
            TradingView
          </button>
        </div>

        <span className="text-[9px] font-mono text-[#8AA897] px-2 py-0.5 rounded-full bg-white/5 border border-white/10">
          {candles.length} bars
        </span>
      </div>

      {/* Active Chart View */}
      {mode === "native" ? (
        <DeltaNativeChart
          candles={candles}
          symbol={symbol}
          tickSize={tickSize}
          latestPrice={latestPrice}
          position={position}
          height={275}
        />
      ) : (
        <TradingViewWidget
          symbol={symbol}
          timeframe={timeframe}
          onSwitchToDeltaChart={() => onModeChange("native")}
          height={275}
        />
      )}
    </div>
  );
};
