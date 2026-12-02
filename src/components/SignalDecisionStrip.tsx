/**
 * APEX PRIME — Signal Decision Strip Component
 * Shows real-time decision outcome (BUY / SELL / WAIT / BLOCKED), scores, and gate reasons
 */

import React, { useState } from "react";
import { ChevronDown, ChevronUp, AlertCircle, CheckCircle2, Clock } from "lucide-react";
import { EntryDecision } from "../server/analysis/types.ts";

interface SignalDecisionStripProps {
  decision?: EntryDecision;
  engineState: string;
}

export const SignalDecisionStrip: React.FC<SignalDecisionStripProps> = ({
  decision,
  engineState,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const outcome = decision?.decision || "WAIT";
  const reasons = decision?.reasons || [];
  const failedGates = decision?.failedGates || [];
  const threshold = decision?.threshold || 60;
  const buyScore = decision?.scores.buyPressureScore || 0;
  const sellScore = decision?.scores.sellPressureScore || 0;
  const qualityScore = decision?.scores.dataQualityScore || 0;

  const getDecisionStyles = () => {
    if (engineState === "IDLE") {
      return {
        text: "text-[#8AA897]",
        border: "border-[#20F58A]/15",
        label: "WAIT (ENGINE IDLE)",
        icon: <Clock className="w-4 h-4 text-[#8AA897]" />,
      };
    }
    switch (outcome) {
      case "BUY":
        return {
          text: "text-[#20F58A]",
          border: "border-[#20F58A]/45",
          label: "BUY CONFIRMED",
          icon: <CheckCircle2 className="w-4 h-4 text-[#20F58A]" />,
        };
      case "SELL":
        return {
          text: "text-[#F05252]",
          border: "border-[#F05252]/45",
          label: "SELL CONFIRMED",
          icon: <CheckCircle2 className="w-4 h-4 text-[#F05252]" />,
        };
      case "BLOCKED":
        return {
          text: "text-[#F05252]",
          border: "border-[#F05252]/40",
          label: "BLOCKED (SAFETY GATE)",
          icon: <AlertCircle className="w-4 h-4 text-[#F05252]" />,
        };
      default:
        return {
          text: "text-[#EAB308]",
          border: "border-[#EAB308]/35",
          label: "WAIT (PENDING)",
          icon: <Clock className="w-4 h-4 text-[#EAB308]" />,
        };
    }
  };

  const style = getDecisionStyles();

  return (
    <div className={`glass-card rounded-2xl overflow-hidden flex flex-col border ${style.border}`}>
      {/* Strip summary row */}
      <div className="flex items-center justify-between p-3 gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {style.icon}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className={`text-xs font-bold font-mono tracking-wider whitespace-nowrap ${style.text}`}>
                {style.label}
              </span>
              <span className="text-[9px] font-mono px-2 py-0.5 glass-tile text-[#8AA897] rounded-full whitespace-nowrap">
                QUAL: {qualityScore}/100
              </span>
            </div>
            <div className="text-[9.5px] text-[#8AA897] font-mono mt-0.5">
              <span>Threshold: {threshold} pts</span>
              <span className="mx-1.5">•</span>
              <span>Diff: {Math.abs(buyScore - sellScore)} pts</span>
            </div>
          </div>
        </div>

        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="glass-tile flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[10px] font-mono text-[#8AA897] hover:text-[#D9FBE7] transition-colors shrink-0 whitespace-nowrap"
        >
          <span>{reasons.length} Reasons</span>
          {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>
      </div>

      {/* Expanded Reasons & Failed Gates */}
      {isExpanded && (
        <div className="px-3 pb-3 pt-2 border-t border-[#20F58A]/15 bg-[#050A07]/60 flex flex-col gap-1.5 text-[10px] font-mono">
          <div className="text-[9px] text-[#8AA897] uppercase tracking-wider font-semibold">
            APEX Deterministic Decision Diagnostics:
          </div>

          {failedGates.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="text-[#F05252] font-semibold flex items-center gap-1">
                <AlertCircle className="w-3 h-3 text-[#F05252]" /> Failed Gates ({failedGates.length}):
              </span>
              {failedGates.map((g, i) => (
                <div key={i} className="pl-4 text-[#F05252]/90">
                  • {g}
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-col gap-1 mt-1">
            <span className="text-[#8AA897] font-semibold">Evaluation Observations:</span>
            {reasons.map((r, i) => (
              <div key={i} className="pl-4 text-[#8AA897]">
                • {r}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
