/**
 * APEX PRIME — Paper Position Card Component
 * Displays active paper position, live PnL, reference levels, and explicit MANUAL CLOSE action
 */

import React from "react";
import { AlertTriangle, CheckCircle, ShieldAlert, X } from "lucide-react";
import { PaperPosition, PaperOrder } from "../server/analysis/types.ts";

interface PaperPositionCardProps {
  position?: PaperPosition;
  pendingOrders?: PaperOrder[];
  onManualClose: (pos: PaperPosition) => void;
  onCancelPending: (orderId: string) => void;
}

export const PaperPositionCard: React.FC<PaperPositionCardProps> = ({
  position,
  pendingOrders = [],
  onManualClose,
  onCancelPending,
}) => {
  if (!position && pendingOrders.length === 0) {
    return (
      <div className="glass-card rounded-2xl p-3 text-center">
        <span className="text-[11px] font-mono text-[#8AA897]">
          No open paper position or pending orders.
        </span>
      </div>
    );
  }

  const isLong = position?.direction === "LONG";
  const pnl = position?.unrealizedPnl ?? 0;
  const pnlPercent = position?.unrealizedPnlPercent ?? 0;
  const isProfit = pnl > 0;
  const isLoss = pnl < 0;

  return (
    <div className="flex flex-col gap-2.5">
      {/* Pending Orders (if any) */}
      {pendingOrders.map((ord) => (
        <div
          key={ord.id}
          className="glass-card rounded-2xl flex items-center justify-between p-2.5 border border-[#EAB308]/40 text-[10px] font-mono"
        >
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-full bg-[#EAB308]/20 text-[#EAB308] font-bold">
              PENDING {ord.orderType}
            </span>
            <span className="text-[#D9FBE7]">
              {ord.direction} {ord.requestedQty} {ord.symbol} @ ${ord.targetPrice}
            </span>
          </div>
          <button
            onClick={() => onCancelPending(ord.id)}
            className="flex items-center gap-1 text-[#F05252] hover:text-[#FF7676] px-2.5 py-1 rounded-xl bg-[#F05252]/15 border border-[#F05252]/30"
          >
            <X className="w-3 h-3" /> Cancel
          </button>
        </div>
      ))}

      {/* Active Position Card */}
      {position && (
        <div className="glass-card flex flex-col rounded-2xl border border-[#20F58A]/35 overflow-hidden shadow-[0_0_20px_rgba(32,245,138,0.1)]">
          {/* Position Top Banner */}
          <div className="flex items-center justify-between px-3 py-2.5 bg-[#050A07]/70 border-b border-[#20F58A]/15">
            <div className="flex items-center gap-2">
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                  isLong
                    ? "bg-[#20F58A]/20 text-[#20F58A] border border-[#20F58A]/40"
                    : "bg-[#F05252]/20 text-[#F05252] border border-[#F05252]/40"
                }`}
              >
                {position.direction} {position.quantity} Contracts
              </span>
              <span className="text-xs font-mono font-bold text-[#D9FBE7]">
                {position.symbol}
              </span>
            </div>

            <div className="text-right font-mono">
              <span
                className={`text-sm font-bold font-mono-numbers ${
                  isProfit ? "text-[#20F58A]" : isLoss ? "text-[#F05252]" : "text-[#8AA897]"
                }`}
              >
                {isProfit ? "+" : ""}
                ${pnl.toFixed(2)}
              </span>
              <span
                className={`text-[10px] ml-1.5 ${
                  isProfit ? "text-[#20F58A]" : isLoss ? "text-[#F05252]" : "text-[#8AA897]"
                }`}
              >
                ({isProfit ? "+" : ""}
                {pnlPercent.toFixed(2)}%)
              </span>
            </div>
          </div>

          {/* Position Metrics Row */}
          <div className="grid grid-cols-2 gap-2 p-2.5 text-[10px] font-mono border-b border-[#20F58A]/12">
            <div className="glass-tile rounded-xl p-2">
              <span className="text-[#8AA897] block text-[9px]">Entry Price</span>
              <span className="text-[#D9FBE7] font-semibold font-mono-numbers">
                ${position.entryPrice.toLocaleString()}
              </span>
            </div>
            <div className="glass-tile rounded-xl p-2 text-right">
              <span className="text-[#8AA897] block text-[9px]">Current Mark Price</span>
              <span className="text-[#D9FBE7] font-semibold font-mono-numbers">
                ${position.markPrice.toLocaleString()}
              </span>
            </div>
            <div className="glass-tile rounded-xl p-2">
              <span className="text-[#8AA897] block text-[9px]">SL Reference (Alert)</span>
              <span className="text-[#F05252] font-semibold font-mono-numbers">
                ${position.entryPlan.stopLoss.toLocaleString()}
              </span>
            </div>
            <div className="glass-tile rounded-xl p-2 text-right">
              <span className="text-[#8AA897] block text-[9px]">TP1 / TP2 References</span>
              <span className="text-[#20F58A] font-semibold font-mono-numbers">
                ${position.entryPlan.takeProfit1.toLocaleString()} / $
                {position.entryPlan.takeProfit2.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Monitor-only Alerts (Section 6F) */}
          {position.slTouched && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-[#F05252]/15 text-[#F05252] text-[10px] font-mono border-b border-[#F05252]/30">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>
                <strong>SL LEVEL TOUCHED:</strong> Position remains open — Manual Close required.
              </span>
            </div>
          )}

          {position.tp1Touched && !position.slTouched && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-[#20F58A]/15 text-[#20F58A] text-[10px] font-mono border-b border-[#20F58A]/30">
              <CheckCircle className="w-3.5 h-3.5 shrink-0" />
              <span>
                <strong>TAKE PROFIT TOUCHED:</strong> In profit! Manual Close when ready to exit.
              </span>
            </div>
          )}

          {position.oppositePressureWarning && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-[#EAB308]/15 text-[#EAB308] text-[10px] font-mono border-b border-[#EAB308]/30">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>
                <strong>OPPOSITE FLOW ALERT:</strong> Strong opposing pressure detected.
              </span>
            </div>
          )}

          {/* Action Row: Big Prominent MANUAL CLOSE Button */}
          <div className="p-3 bg-[#050A07]/70 flex items-center justify-between gap-3">
            <span className="text-[9px] font-mono text-[#8AA897] leading-tight">
              Manual close only policy.
              <br />
              Levels are alerts, not auto-exits.
            </span>

            <button
              onClick={() => onManualClose(position)}
              className="px-4 py-2 bg-[#F05252] hover:bg-[#E03A3A] text-white font-mono font-bold text-xs rounded-xl tracking-wider shadow-[0_0_14px_rgba(240,82,82,0.38)] active:scale-[0.98] transition-all"
            >
              MANUAL CLOSE
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
