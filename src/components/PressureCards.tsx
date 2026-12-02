/**
 * APEX PRIME — Pressure Cards Component
 * Weighted estimated Buy/Sell pressure model scores and CVD metrics
 */

import React from "react";
import { PressureScores, AggressorFlowState } from "../server/analysis/types.ts";

interface PressureCardsProps {
  scores?: PressureScores;
  flowState?: AggressorFlowState;
}

export const PressureCards: React.FC<PressureCardsProps> = ({ scores, flowState }) => {
  const buyScore = scores?.buyPressureScore ?? 50;
  const sellScore = scores?.sellPressureScore ?? 50;
  const sessionCvd = flowState?.sessionCvd ?? 0;
  const cvdSlope1m = flowState?.windows["1m"].cvdSlope ?? 0;

  const buyDominance = buyScore / Math.max(1, buyScore + sellScore);
  const buyPercent = Math.round(buyDominance * 100);

  return (
    <div className="glass-card rounded-2xl p-3 flex flex-col gap-2.5">
      {/* Header with explicit estimation notice (Section 3C) */}
      <div className="flex items-center justify-between text-[10px]">
        <span className="font-mono text-[#D9FBE7] font-bold tracking-wider">
          ESTIMATED PRESSURE MODEL
        </span>
        <span className="text-[9px] font-mono text-[#8AA897] px-2 py-0.5 rounded-full bg-white/5 border border-white/10">
          Score 0–100
        </span>
      </div>

      {/* Main Score Tiles */}
      <div className="grid grid-cols-2 gap-2.5">
        {/* Estimated Buy Pressure */}
        <div className="glass-tile flex flex-col p-2.5 rounded-xl relative overflow-hidden">
          <div className="absolute top-0 left-0 h-[2px] bg-gradient-to-r from-[#20F58A] to-[#0EA765] w-full" />
          <span className="text-[10px] text-[#8AA897] font-mono">
            Buy Pressure
          </span>
          <div className="flex items-baseline gap-1 mt-1">
            <span className="text-xl font-bold font-mono-numbers text-[#20F58A]">{buyScore}</span>
            <span className="text-[10px] text-[#8AA897] font-mono">/100</span>
          </div>
          <span className="text-[9px] text-[#8AA897]/80 font-mono mt-0.5">
            Aggressive buyer demand
          </span>
        </div>

        {/* Estimated Sell Pressure */}
        <div className="glass-tile flex flex-col p-2.5 rounded-xl relative overflow-hidden">
          <div className="absolute top-0 left-0 h-[2px] bg-gradient-to-r from-[#F05252] to-[#B91C1C] w-full" />
          <span className="text-[10px] text-[#8AA897] font-mono">
            Sell Pressure
          </span>
          <div className="flex items-baseline gap-1 mt-1">
            <span className="text-xl font-bold font-mono-numbers text-[#F05252]">{sellScore}</span>
            <span className="text-[10px] text-[#8AA897] font-mono">/100</span>
          </div>
          <span className="text-[9px] text-[#8AA897]/80 font-mono mt-0.5">
            Aggressive seller demand
          </span>
        </div>
      </div>

      {/* Ratio Bar */}
      <div className="flex flex-col gap-1">
        <div className="flex justify-between text-[9px] font-mono text-[#8AA897]">
          <span>Buy: {buyScore}</span>
          <span>Diff: {buyScore - sellScore > 0 ? `+${buyScore - sellScore}` : buyScore - sellScore} pts</span>
          <span>Sell: {sellScore}</span>
        </div>
        <div className="w-full h-1.5 bg-[#F05252]/35 rounded-full overflow-hidden flex">
          <div
            className="h-full bg-[#20F58A] rounded-full transition-all duration-300 shadow-[0_0_8px_rgba(32,245,138,0.5)]"
            style={{ width: `${buyPercent}%` }}
          />
        </div>
      </div>

      {/* CVD & Slope Row */}
      <div className="grid grid-cols-2 gap-2 text-[10px] font-mono pt-1.5 border-t border-[#20F58A]/12">
        <div className="glass-tile rounded-xl px-2.5 py-1.5 flex flex-col">
          <span className="text-[9px] text-[#8AA897]">Session CVD</span>
          <span
            className={`font-semibold font-mono-numbers mt-0.5 ${
              sessionCvd >= 0 ? "text-[#20F58A]" : "text-[#F05252]"
            }`}
          >
            {sessionCvd >= 0 ? "+" : ""}${Math.round(sessionCvd).toLocaleString()}
          </span>
        </div>

        <div className="glass-tile rounded-xl px-2.5 py-1.5 flex flex-col items-end">
          <span className="text-[9px] text-[#8AA897]">1m CVD Slope</span>
          <span
            className={`font-semibold font-mono-numbers mt-0.5 ${
              cvdSlope1m >= 0 ? "text-[#20F58A]" : "text-[#F05252]"
            }`}
          >
            {cvdSlope1m >= 0 ? "+" : ""}
            {cvdSlope1m.toFixed(2)}/s
          </span>
        </div>
      </div>
    </div>
  );
};
