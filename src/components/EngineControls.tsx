/**
 * APEX PRIME — Engine Controls Component
 * Market picker trigger, timeframe selector, START ENGINE & STOP ENGINE actions
 */

import React from "react";
import { Play, Square, ChevronDown, Loader2, FileText } from "lucide-react";
import { AnalysisCoordinatorState } from "../server/analysis/types.ts";

interface EngineControlsProps {
  state: AnalysisCoordinatorState | null;
  onOpenMarketSelector: () => void;
  onSelectTimeframe: (tf: string) => void;
  onStartEngine: () => void;
  onStopEngine: () => void;
  onOpenAudit?: () => void;
  isActionLoading: boolean;
}

const TIMEFRAMES = ["1m", "3m", "5m", "15m", "1h"];

export const EngineControls: React.FC<EngineControlsProps> = ({
  state,
  onOpenMarketSelector,
  onSelectTimeframe,
  onStartEngine,
  onStopEngine,
  onOpenAudit,
  isActionLoading,
}) => {
  const engineState = state?.engineState || "IDLE";
  const currentSymbol = state?.symbol || "BTCUSD";
  const currentTimeframe = state?.timeframe || "1m";
  const product = state?.product;
  const isRunning = engineState === "RUNNING";
  const isConnecting = engineState === "CONNECTING";

  const contractBadge = product?.contract_type?.includes("perpetual")
    ? "PERP"
    : product?.contract_type === "futures"
    ? "FUT"
    : product?.contract_type?.includes("option")
    ? "OPT"
    : "PERP";

  return (
    <div className="glass-card rounded-2xl p-3 flex flex-col gap-2.5">
      {/* Top row: START ENGINE (left) + STOP ENGINE (right) */}
      <div className="grid grid-cols-2 gap-2.5">
        {/* START ENGINE */}
        <button
          onClick={onStartEngine}
          disabled={isRunning || isConnecting || isActionLoading}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-semibold tracking-wider transition-all ${
            isRunning
              ? "glass-tile text-[#8AA897] cursor-not-allowed opacity-55"
              : isConnecting || isActionLoading
              ? "bg-[#20F58A]/25 text-[#20F58A] border border-[#20F58A]/60 cursor-wait backdrop-blur-md"
              : "bg-gradient-to-r from-[#20F58A] to-[#0EA765] hover:brightness-110 text-[#050806] font-bold shadow-[0_0_18px_rgba(32,245,138,0.35)] active:scale-[0.98]"
          }`}
        >
          {isConnecting || isActionLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-[#20F58A]" />
              <span>STARTING...</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>START ENGINE</span>
            </>
          )}
        </button>

        {/* STOP ENGINE */}
        <button
          onClick={onStopEngine}
          disabled={!isRunning || isActionLoading}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-semibold tracking-wider transition-all ${
            isRunning
              ? "bg-[#F05252]/15 hover:bg-[#F05252]/25 text-[#F05252] border border-[#F05252]/40 backdrop-blur-md active:scale-[0.98]"
              : "glass-tile text-[#8AA897] cursor-not-allowed opacity-55"
          }`}
        >
          <Square className="w-3.5 h-3.5 fill-current" />
          <span>STOP ENGINE</span>
        </button>
      </div>

      {/* Second row: Market Selector (left) + Timeframe pills (right) */}
      <div className="flex items-center justify-between gap-2">
        <button
          onClick={onOpenMarketSelector}
          className="glass-tile flex items-center gap-1.5 px-3 py-2 hover:border-[#20F58A]/50 rounded-xl text-xs font-mono text-[#D9FBE7] transition-all whitespace-nowrap shrink-0"
        >
          <span className="font-bold text-[#20F58A]">{currentSymbol}</span>
          <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[#20F58A]/10 text-[#8AA897] border border-[#20F58A]/20">
            {contractBadge}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-[#8AA897]" />
        </button>

        {/* Timeframe selector chips */}
        <div className="glass-tile flex items-center gap-0.5 p-1 rounded-xl overflow-x-auto">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              onClick={() => onSelectTimeframe(tf)}
              className={`px-2 py-1 rounded-lg text-[10px] font-mono transition-all whitespace-nowrap ${
                currentTimeframe === tf
                  ? "bg-[#20F58A]/20 text-[#20F58A] font-bold border border-[#20F58A]/40 shadow-[0_0_8px_rgba(32,245,138,0.18)]"
                  : "text-[#8AA897] hover:text-[#D9FBE7]"
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      {/* Helper notice */}
      <div className="text-[10px] text-[#8AA897] font-mono flex items-center justify-between pt-0.5">
        <span>
          Lot Size: <strong className="text-[#D9FBE7]">{state?.config.manualLotSize || 1}</strong> contract
          {(state?.config.manualLotSize || 1) > 1 ? "s" : ""}
        </span>
        <div className="flex items-center gap-2">
          <span className="text-[9px] text-[#8AA897]/80">
            {isRunning ? "Auto-Paper Order Enabled" : "Engine Idle — Press Start"}
          </span>
          {onOpenAudit && (
            <button
              onClick={onOpenAudit}
              className="p-1 rounded-lg glass-tile text-[#8AA897] hover:text-[#20F58A] transition-colors"
              title="Audit Trail"
            >
              <FileText className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
