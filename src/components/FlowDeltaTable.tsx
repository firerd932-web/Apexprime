/**
 * APEX PRIME — Flow Delta Table Component
 * Rolling trade-flow windows (5s, 15s, 1m, 5m) with buy/sell delta and CVD metrics
 */

import React from "react";
import { AggressorFlowState } from "../server/analysis/types.ts";

interface FlowDeltaTableProps {
  flowState?: AggressorFlowState;
}

export const FlowDeltaTable: React.FC<FlowDeltaTableProps> = ({ flowState }) => {
  const windows = flowState?.windows;
  const list: ("5s" | "15s" | "1m" | "5m")[] = ["5s", "15s", "1m", "5m"];

  return (
    <div className="glass-card rounded-2xl p-3 flex flex-col gap-2.5">
      {/* Header */}
      <div className="flex items-center justify-between text-[10px] font-mono">
        <span className="text-[#D9FBE7] font-bold tracking-wider">ROLLING ORDER FLOW DELTA</span>
        <div className="flex items-center gap-1.5 text-[9px] text-[#8AA897] px-2 py-0.5 rounded-full bg-white/5 border border-white/10">
          <span>Cls: {flowState?.classifiedTradeCount || 0}</span>
          <span>•</span>
          <span>Unk: {flowState?.unknownTradeCount || 0}</span>
        </div>
      </div>

      {/* Horizontally scrollable compact table on mobile */}
      <div className="glass-tile rounded-xl p-1.5 overflow-x-auto">
        <table className="w-full text-left text-[10px] font-mono border-collapse min-w-[320px]">
          <thead>
            <tr className="border-b border-[#20F58A]/15 text-[#8AA897] text-[9px]">
              <th className="py-1 px-1.5">Window</th>
              <th className="py-1 px-1.5 text-right">Agg Buy</th>
              <th className="py-1 px-1.5 text-right">Agg Sell</th>
              <th className="py-1 px-1.5 text-right">Delta</th>
              <th className="py-1 px-1.5 text-right">Ratio</th>
              <th className="py-1 px-1.5 text-right">CVD Δ</th>
            </tr>
          </thead>
          <tbody>
            {list.map((key) => {
              const w = windows?.[key];
              const delta = w?.deltaNotional ?? 0;
              const ratio = w?.deltaRatio ?? 0;
              const cvd = w?.cvdChange ?? 0;
              const isPositive = delta > 0;
              const isNegative = delta < 0;

              return (
                <tr
                  key={key}
                  className="border-b border-[#20F58A]/8 last:border-b-0 hover:bg-[#20F58A]/5 transition-colors"
                >
                  <td className="py-1.5 px-1.5 font-bold text-[#D9FBE7]">{key}</td>
                  <td className="py-1.5 px-1.5 text-right text-[#20F58A] font-mono-numbers">
                    ${Math.round(w?.aggBuyNotional ?? 0).toLocaleString()}
                  </td>
                  <td className="py-1.5 px-1.5 text-right text-[#F05252] font-mono-numbers">
                    ${Math.round(w?.aggSellNotional ?? 0).toLocaleString()}
                  </td>
                  <td
                    className={`py-1.5 px-1.5 text-right font-semibold font-mono-numbers ${
                      isPositive ? "text-[#20F58A]" : isNegative ? "text-[#F05252]" : "text-[#8AA897]"
                    }`}
                  >
                    {isPositive ? "+" : ""}
                    ${Math.round(delta).toLocaleString()}
                  </td>
                  <td
                    className={`py-1.5 px-1.5 text-right font-mono-numbers ${
                      ratio > 0 ? "text-[#20F58A]" : ratio < 0 ? "text-[#F05252]" : "text-[#8AA897]"
                    }`}
                  >
                    {ratio > 0 ? "+" : ""}
                    {(ratio * 100).toFixed(0)}%
                  </td>
                  <td
                    className={`py-1.5 px-1.5 text-right font-mono-numbers ${
                      cvd > 0 ? "text-[#20F58A]" : cvd < 0 ? "text-[#F05252]" : "text-[#8AA897]"
                    }`}
                  >
                    {cvd > 0 ? "+" : ""}
                    ${Math.round(cvd).toLocaleString()}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="text-[9px] text-[#8AA897] font-mono">
        Aggressive trades classified via Delta compact role (<code className="text-[#D9FBE7]">r=t</code> buy,{" "}
        <code className="text-[#D9FBE7]">r=m</code> sell).
      </div>
    </div>
  );
};
