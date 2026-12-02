/**
 * APEX PRIME — Trades History View
 * Displays audit log of completed manual-closed paper positions and realized PnL
 */

import React, { useEffect, useState } from "react";
import { History, ArrowUpRight, ArrowDownRight, RefreshCw } from "lucide-react";
import { PaperOrder } from "../server/analysis/types.ts";

export const TradesView: React.FC = () => {
  const [trades, setTrades] = useState<PaperOrder[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const loadTrades = async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/paper/trades");
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.trades)) {
          setTrades(json.trades);
        }
      }
    } catch {
      // Ignored
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadTrades();
  }, []);

  return (
    <div className="flex flex-col px-2.5 pt-2.5 gap-2.5 font-mono text-[11px] pb-24">
      {/* Header */}
      <div className="glass-card rounded-2xl px-3.5 py-2.5 flex items-center justify-between">
        <div>
          <h3 className="font-bold text-xs text-[#D9FBE7]">PAPER TRADE HISTORY</h3>
          <span className="text-[10px] text-[#8AA897]">
            {trades.length} closed position{trades.length === 1 ? "" : "s"}
          </span>
        </div>

        <button
          onClick={loadTrades}
          className="p-2 rounded-xl glass-tile text-[#8AA897] hover:text-[#20F58A] hover:border-[#20F58A]/40 transition-colors"
          title="Refresh Trade History"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Trades List */}
      <div className="flex flex-col gap-2">
        {trades.length === 0 ? (
          <div className="p-8 text-center glass-card rounded-2xl flex flex-col items-center justify-center gap-2">
            <History className="w-8 h-8 text-[#8AA897]/40" />
            <span className="text-[#D9FBE7] font-semibold">No completed paper trades yet.</span>
            <span className="text-[9.5px] text-[#8AA897]/80 max-w-xs leading-relaxed">
              When an APEX trade setup fills and you later tap MANUAL CLOSE, the settled trade will appear here.
            </span>
          </div>
        ) : (
          trades.map((t) => {
            const isBuy = t.direction === "BUY";
            const netPnl = t.netPnl ?? 0;
            const isProfit = netPnl > 0;
            const isLoss = netPnl < 0;

            return (
              <div
                key={t.id}
                className="p-3.5 rounded-2xl glass-card flex flex-col gap-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${
                        isBuy
                          ? "bg-[#20F58A]/15 text-[#20F58A] border border-[#20F58A]/30"
                          : "bg-[#F05252]/15 text-[#F05252] border border-[#F05252]/30"
                      }`}
                    >
                      {isBuy ? "LONG" : "SHORT"} {t.filledQty} Contracts
                    </span>
                    <span className="font-bold text-xs text-[#D9FBE7]">{t.symbol}</span>
                  </div>

                  <div className="text-right">
                    <span
                      className={`text-xs font-bold font-mono-numbers ${
                        isProfit ? "text-[#20F58A]" : isLoss ? "text-[#F05252]" : "text-[#8AA897]"
                      }`}
                    >
                      {isProfit ? "+" : ""}
                      ${netPnl.toFixed(2)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-[10px] text-[#8AA897] glass-tile p-2 rounded-xl">
                  <div>
                    Fill: <strong className="text-[#D9FBE7] font-mono-numbers">${t.fillPrice?.toLocaleString()}</strong>
                  </div>
                  <div className="text-right">
                    Close: <strong className="text-[#D9FBE7] font-mono-numbers">${t.closePrice?.toLocaleString()}</strong>
                  </div>
                  <div>
                    Fees: <strong className="text-[#8AA897] font-mono-numbers">${t.fee.toFixed(4)}</strong>
                  </div>
                  <div className="text-right text-[9px]">
                    {t.closedAt ? new Date(t.closedAt).toLocaleTimeString() : "—"}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
