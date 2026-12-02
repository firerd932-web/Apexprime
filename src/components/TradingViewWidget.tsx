/**
 * APEX PRIME — TradingView Widget Component
 * Exact symbol mapping for verified Delta Exchange India listings (e.g. DELTAIN:BTCUSD.P)
 * CRITICAL FIX: NEVER FALLBACK TO BINANCE OR ANOTHER VENUE.
 */

import React, { useMemo } from "react";
import { AlertTriangle } from "lucide-react";

interface TradingViewWidgetProps {
  symbol: string;
  timeframe: string;
  onSwitchToDeltaChart: () => void;
  height?: number;
}

// Exact verified TradingView exchange symbols for Delta India (Section 7B)
const VERIFIED_TRADINGVIEW_MAP: Record<string, string> = {
  BTCUSD: "DELTAIN:BTCUSD.P",
  ETHUSD: "DELTAIN:ETHUSD.P",
};

function mapTimeframeToTvInterval(timeframe: string): string {
  switch (timeframe) {
    case "1m":
      return "1";
    case "3m":
      return "3";
    case "5m":
      return "5";
    case "15m":
      return "15";
    case "30m":
      return "30";
    case "1h":
      return "60";
    case "2h":
      return "120";
    case "4h":
      return "240";
    case "6h":
      return "360";
    case "12h":
      return "720";
    case "1d":
      return "D";
    case "1w":
      return "W";
    default:
      return "1";
  }
}

export const TradingViewWidget: React.FC<TradingViewWidgetProps> = ({
  symbol,
  timeframe,
  onSwitchToDeltaChart,
  height = 290,
}) => {
  const tvSymbol = VERIFIED_TRADINGVIEW_MAP[symbol.toUpperCase()];
  const interval = mapTimeframeToTvInterval(timeframe);

  const iframeSrc = useMemo(() => {
    if (!tvSymbol) return "";
    const host = typeof window !== "undefined" ? window.location.hostname || "localhost" : "localhost";
    const pageUri = typeof window !== "undefined" ? window.location.href : "";

    const hashPayload = {
      symbol: tvSymbol,
      interval,
      timezone: "Etc/UTC",
      theme: "dark",
      style: "1",
      backgroundColor: "rgba(5, 8, 6, 1)",
      gridColor: "rgba(25, 53, 38, 0.4)",
      autosize: true,
      allow_symbol_change: false,
      hide_top_toolbar: false,
      hide_legend: false,
      save_image: false,
      support_host: "https://www.tradingview.com",
      utm_source: host,
      utm_medium: "widget",
      utm_campaign: "advanced-chart",
      "page-uri": pageUri,
    };

    const url = new URL("https://www.tradingview-widget.com/embed-widget/advanced-chart/");
    url.searchParams.set("locale", "en");
    url.hash = encodeURIComponent(JSON.stringify(hashPayload));
    return url.toString();
  }, [tvSymbol, interval]);

  if (!tvSymbol) {
    return (
      <div
        className="flex flex-col items-center justify-center p-6 text-center bg-[#050806]/90"
        style={{ height: `${height}px` }}
      >
        <AlertTriangle className="w-8 h-8 text-[#EAB308] mb-2" />
        <h4 className="text-xs font-bold text-[#D9FBE7] mb-1">
          TradingView Listing Unavailable for {symbol}
        </h4>
        <p className="text-[11px] text-[#8AA897] max-w-xs mb-3 font-mono">
          Only verified Delta India contracts are mapped (e.g. BTCUSD, ETHUSD).
          Third-party venues like Binance are prohibited by spec.
        </p>
        <button
          onClick={onSwitchToDeltaChart}
          className="px-3.5 py-2 bg-[#20F58A]/15 text-[#20F58A] border border-[#20F58A]/40 rounded-xl text-xs font-mono font-semibold hover:bg-[#20F58A]/25 transition-colors"
        >
          Switch to Delta Live Chart
        </button>
      </div>
    );
  }

  return (
    <div className="relative w-full overflow-hidden bg-[#050806]/90">
      <iframe
        key={`${tvSymbol}-${interval}`}
        src={iframeSrc}
        title={`${tvSymbol} TradingView Chart`}
        style={{ height: `${height}px`, width: "100%", display: "block", border: 0 }}
        scrolling="no"
        allowFullScreen
      />
    </div>
  );
};
