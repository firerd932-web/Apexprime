/**
 * APEX PRIME — News Panel Component
 * Official macro and protocol RSS feeds, news gate status, and data trust verification
 */

import React, { useState } from "react";
import { Newspaper, ChevronDown, ChevronUp, ExternalLink, ShieldCheck, AlertTriangle } from "lucide-react";
import { NewsGateStatus } from "../server/analysis/types.ts";

interface NewsPanelProps {
  newsGate?: NewsGateStatus;
  engineState: string;
}

export const NewsPanel: React.FC<NewsPanelProps> = ({ newsGate, engineState }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const items = newsGate?.activeItems || [];
  const status = newsGate?.state || "NEUTRAL";
  const reason = newsGate?.reason || "No active macro restrictions";

  const getStatusBadge = () => {
    switch (status) {
      case "BLOCKED":
        return (
          <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-mono font-bold whitespace-nowrap bg-[#F05252]/20 text-[#F05252] border border-[#F05252]/40">
            <AlertTriangle className="w-2.5 h-2.5" />
            BLOCKED
          </span>
        );
      case "CAUTION":
        return (
          <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-mono font-bold whitespace-nowrap bg-[#EAB308]/20 text-[#EAB308] border border-[#EAB308]/40">
            <AlertTriangle className="w-2.5 h-2.5" />
            CAUTION
          </span>
        );
      default:
        return (
          <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-mono font-bold whitespace-nowrap bg-[#20F58A]/15 text-[#20F58A] border border-[#20F58A]/30">
            <ShieldCheck className="w-2.5 h-2.5" />
            PERMITTED
          </span>
        );
    }
  };

  return (
    <div className="glass-card rounded-2xl overflow-hidden flex flex-col">
      {/* Header bar */}
      <div
        onClick={() => setIsExpanded(!isExpanded)}
        className="flex items-center justify-between p-3 cursor-pointer hover:bg-[#20F58A]/5 transition-colors gap-2"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-xl glass-tile flex items-center justify-center shrink-0">
            <Newspaper className="w-3.5 h-3.5 text-[#20F58A]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-bold font-mono text-[#D9FBE7] whitespace-nowrap">
                MACRO & PROTOCOL NEWS
              </span>
              {getStatusBadge()}
            </div>
            <div className="text-[9px] text-[#8AA897] font-mono mt-0.5 truncate">
              {engineState === "IDLE"
                ? "News engine paused in IDLE (starts on START)"
                : reason}
            </div>
          </div>
        </div>

        <button className="text-[#8AA897] p-1 shrink-0">
          {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {/* Expanded News Articles */}
      {isExpanded && (
        <div className="px-3 pb-3 flex flex-col gap-2 border-t border-[#20F58A]/15 bg-[#050A07]/60 text-[10px] font-mono">
          <div className="text-[9px] text-[#8AA897] pt-2">
            Verified official press releases (Federal Reserve, US SEC, CFTC, Bitcoin Core, Ethereum Foundation):
          </div>

          {items.map((item) => (
            <div
              key={item.id}
              className="p-2.5 rounded-xl glass-tile flex flex-col gap-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#D9FBE7] text-[11px] line-clamp-1">
                  {item.headline}
                </span>
                {item.impactScore !== "NEUTRAL" && (
                  <span
                    className={`text-[8px] font-bold px-1.5 py-0.5 rounded-full ${
                      item.impactScore === "BLOCKED"
                        ? "bg-[#F05252]/20 text-[#F05252]"
                        : "bg-[#EAB308]/20 text-[#EAB308]"
                    }`}
                  >
                    {item.impactScore}
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between text-[9px] text-[#8AA897]">
                <div className="flex items-center gap-1.5">
                  <span className="text-[#20F58A]">{item.publisher}</span>
                  <span>•</span>
                  <span>{item.category}</span>
                </div>
                <span>{item.publishedTime}</span>
              </div>

              <div className="flex items-center justify-between text-[8px] text-[#8AA897] pt-1 border-t border-[#20F58A]/10">
                <span>Trust: {item.dataTrust}</span>
                {item.link && (
                  <a
                    href={item.link}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-0.5 text-[#20F58A] hover:underline"
                  >
                    Source <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                )}
              </div>
            </div>
          ))}

          <div className="text-[9px] text-[#8AA897]/70 font-mono mt-1">
            Economic calendar not configured (optional provider). Deterministic APEX gates enforce rules.
          </div>
        </div>
      )}
    </div>
  );
};
