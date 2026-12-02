/**
 * APEX PRIME — Header Status Component
 * Displays brand, market feed health, engine status, and paper simulation disclaimer
 */

import React from "react";
import { Wifi, FileText, Zap } from "lucide-react";
import { AnalysisCoordinatorState } from "../server/analysis/types.ts";

interface HeaderStatusProps {
  state: AnalysisCoordinatorState | null;
  onOpenAudit: () => void;
}

export const HeaderStatus: React.FC<HeaderStatusProps> = ({ state, onOpenAudit }) => {
  const feedOverall = state?.feedHealth.overall || "IDLE";
  const symbol = state?.symbol || "BTCUSD";

  const isLiveWs = feedOverall === "LIVE_WS";

  return (
    <header className="sticky top-0 z-30 px-2.5 pt-2 pb-1.5 bg-[#030604]/70 backdrop-blur-xl">
      <div className="glass-card rounded-2xl px-3 py-2 flex items-center justify-between gap-2 border border-[#20F58A]/25 shadow-[0_8px_28px_rgba(0,0,0,0.65),0_0_20px_rgba(32,245,138,0.08)]">
        {/* Left: Glowing Emblem + APEX ENGINE Title */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 shrink-0 rounded-xl bg-gradient-to-br from-[#20F58A]/30 via-[#0EA765]/15 to-transparent border border-[#20F58A]/50 flex items-center justify-center text-[#20F58A] shadow-[0_0_14px_rgba(32,245,138,0.28)]">
            <Zap className="w-4 h-4 fill-[#20F58A]/30" />
          </div>
          <div className="min-w-0 flex flex-col">
            <span className="font-bold text-[14px] tracking-[0.14em] text-[#D9FBE7] whitespace-nowrap leading-tight">
              APEX ENGINE
            </span>
            <div className="text-[9px] text-[#8AA897] font-mono flex items-center gap-1.5 whitespace-nowrap mt-0.5">
              <span className="text-[#20F58A]/90 font-semibold">{symbol}</span>
              <span className="text-[#20F58A]/40">•</span>
              <span>PAPER TERMINAL</span>
            </div>
          </div>
        </div>

        {/* Right: Live Feed Pill + Audit Trail Trigger */}
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`flex items-center gap-1.5 px-2 py-1 rounded-xl text-[9px] font-mono whitespace-nowrap border ${
              isLiveWs
                ? "text-[#20F58A] bg-[#20F58A]/12 border-[#20F58A]/35 shadow-[0_0_10px_rgba(32,245,138,0.18)]"
                : "text-[#8AA897] bg-white/5 border-white/10"
            }`}
          >
            {isLiveWs ? (
              <Wifi className="w-2.5 h-2.5 text-[#20F58A]" />
            ) : (
              <span className="w-1.5 h-1.5 rounded-full bg-[#20F58A]/70 animate-pulse" />
            )}
            <span>{isLiveWs ? "LIVE" : "PAPER"}</span>
          </span>

          <button
            onClick={onOpenAudit}
            className="w-8 h-8 rounded-xl glass-tile flex items-center justify-center text-[#8AA897] hover:text-[#20F58A] hover:border-[#20F58A]/45 transition-colors"
            title="Audit Trail"
          >
            <FileText className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};
