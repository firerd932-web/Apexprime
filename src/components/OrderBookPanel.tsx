/**
 * APEX PRIME — Order Book Panel Component
 * Displays resting L2 book liquidity, depth-weighted imbalance, spread, and sequence health
 */

import React from "react";
import { OrderBookMetrics } from "../server/analysis/types.ts";

interface OrderBookPanelProps {
  metrics?: OrderBookMetrics;
  orderBookState?: {
    bids: { price: number; size: number }[];
    asks: { price: number; size: number }[];
    source: string;
    isSequenceValid: boolean;
  };
}

export const OrderBookPanel: React.FC<OrderBookPanelProps> = ({
  metrics,
  orderBookState,
}) => {
  const bestBid = metrics?.bestBid ?? 0;
  const bestAsk = metrics?.bestAsk ?? 0;
  const spread = metrics?.spread ?? 0;
  const spreadBps = metrics?.spreadBps ?? 0;
  const imbalance = metrics?.depthWeightedImbalance ?? 0;
  const top10BidDepth = metrics?.top10BidDepth ?? 0;
  const top10AskDepth = metrics?.top10AskDepth ?? 0;

  const bids = orderBookState?.bids?.slice(0, 5) || [];
  const asks = orderBookState?.asks?.slice(0, 5) || [];

  const formatBookPrice = (p: number) => {
    if (!p || isNaN(p)) return "0";
    const maxDec = p < 0.01 ? 6 : p < 10 ? 4 : 2;
    return p.toLocaleString(undefined, { maximumFractionDigits: maxDec });
  };

  return (
    <div className="glass-card rounded-2xl p-3 flex flex-col gap-2.5">
      {/* Header with mandatory distinction (Section 8E) */}
      <div className="flex items-center justify-between text-[10px] font-mono">
        <span className="text-[#D9FBE7] font-bold tracking-wider">ORDER BOOK LIQUIDITY</span>
        <span className="text-[9px] px-2 py-0.5 rounded-full glass-tile text-[#8AA897]">
          {orderBookState?.source === "WS_UPDATE" || orderBookState?.source === "WS_SNAPSHOT"
            ? "WS FEED"
            : "REST SNAPSHOT"}
        </span>
      </div>

      <div className="text-[9px] text-[#8AA897] font-mono">
        RESTING ORDER-BOOK LIQUIDITY — NOT EXECUTED VOLUME
      </div>

      {/* Spread & Imbalance Summary */}
      <div className="grid grid-cols-3 gap-1.5 p-2.5 rounded-xl glass-tile text-[10px] font-mono">
        <div>
          <span className="text-[9px] text-[#8AA897] block">Best Bid / Ask</span>
          <span className="text-[#20F58A] font-mono-numbers">${formatBookPrice(bestBid)}</span>
          <span className="text-[#8AA897] mx-0.5">/</span>
          <span className="text-[#F05252] font-mono-numbers">${formatBookPrice(bestAsk)}</span>
        </div>

        <div>
          <span className="text-[9px] text-[#8AA897] block">Spread</span>
          <span className="text-[#D9FBE7] font-mono-numbers">
            ${spread < 0.01 ? spread.toFixed(4) : spread.toFixed(2)} ({spreadBps.toFixed(1)} bps)
          </span>
        </div>

        <div className="text-right">
          <span className="text-[9px] text-[#8AA897] block">Imbalance</span>
          <span
            className={`font-semibold font-mono-numbers ${
              imbalance > 0 ? "text-[#20F58A]" : imbalance < 0 ? "text-[#F05252]" : "text-[#8AA897]"
            }`}
          >
            {imbalance > 0 ? "+" : ""}
            {(imbalance * 100).toFixed(1)}%
          </span>
        </div>
      </div>

      {/* Top 5 Bids vs Top 5 Asks */}
      <div className="grid grid-cols-2 gap-2 text-[10px] font-mono">
        {/* Bids */}
        <div className="glass-tile rounded-xl p-2 flex flex-col gap-1">
          <div className="flex justify-between text-[9px] text-[#8AA897] border-b border-[#20F58A]/15 pb-1">
            <span>Bid Price</span>
            <span>Size</span>
          </div>
          {bids.map((b, idx) => (
            <div key={idx} className="flex justify-between items-center text-[10px] font-mono-numbers">
              <span className="text-[#20F58A]">${formatBookPrice(b.price)}</span>
              <span className="text-[#8AA897]">{b.size.toFixed(2)}</span>
            </div>
          ))}
          <div className="text-[9px] text-[#8AA897] pt-1 border-t border-[#20F58A]/10">
            Top 10: ${Math.round(top10BidDepth).toLocaleString()}
          </div>
        </div>

        {/* Asks */}
        <div className="glass-tile rounded-xl p-2 flex flex-col gap-1">
          <div className="flex justify-between text-[9px] text-[#8AA897] border-b border-[#20F58A]/15 pb-1">
            <span>Ask Price</span>
            <span>Size</span>
          </div>
          {asks.map((a, idx) => (
            <div key={idx} className="flex justify-between items-center text-[10px] font-mono-numbers">
              <span className="text-[#F05252]">${formatBookPrice(a.price)}</span>
              <span className="text-[#8AA897]">{a.size.toFixed(2)}</span>
            </div>
          ))}
          <div className="text-[9px] text-[#8AA897] pt-1 border-t border-[#20F58A]/10 text-right">
            Top 10: ${Math.round(top10AskDepth).toLocaleString()}
          </div>
        </div>
      </div>
    </div>
  );
};
