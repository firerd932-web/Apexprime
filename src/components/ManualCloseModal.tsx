/**
 * APEX PRIME — Manual Close Confirmation Modal
 * Strict confirmation required before settling simulated paper position
 */

import React from "react";
import { X, AlertTriangle, Check } from "lucide-react";
import { PaperPosition, DeltaProduct, OrderBookMetrics } from "../server/analysis/types.ts";
import { calculatePositionPnl, calculateSimulatedFee, roundToTickSize } from "../server/analysis/math.ts";

interface ManualCloseModalProps {
  position: PaperPosition | null;
  product: DeltaProduct | null;
  latestPrice: number;
  obMetrics?: OrderBookMetrics;
  onConfirm: () => void;
  onClose: () => void;
  isLoading: boolean;
}

export const ManualCloseModal: React.FC<ManualCloseModalProps> = ({
  position,
  product,
  latestPrice,
  obMetrics,
  onConfirm,
  onClose,
  isLoading,
}) => {
  if (!position || !product) return null;

  const isLong = position.direction === "LONG";
  const tick = parseFloat(product.tick_size || "0.1") || 0.1;

  // Estimated exit price
  let exitPrice = latestPrice;
  if (isLong) {
    exitPrice = obMetrics && obMetrics.bestBid > 0 ? obMetrics.bestBid : latestPrice;
    exitPrice = Math.max(0.0001, exitPrice - tick);
  } else {
    exitPrice = obMetrics && obMetrics.bestAsk > 0 ? obMetrics.bestAsk : latestPrice;
    exitPrice += tick;
  }
  exitPrice = roundToTickSize(exitPrice, product.tick_size);

  const estimatedFee = calculateSimulatedFee(product, position.quantity, exitPrice, true);
  const pnlCalc = calculatePositionPnl(
    product,
    position.direction,
    position.quantity,
    position.entryPrice,
    exitPrice,
    estimatedFee
  );

  const isProfit = pnlCalc.netPnl > 0;
  const isLoss = pnlCalc.netPnl < 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-150">
      <div className="relative w-full max-w-sm rounded-2xl glass-card p-4 flex flex-col gap-3 shadow-2xl font-mono text-[11px]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#20F58A]/15 pb-2.5">
          <div className="flex items-center gap-1.5 text-[#D9FBE7] font-bold">
            <AlertTriangle className="w-4 h-4 text-[#F05252]" />
            <span>CONFIRM MANUAL CLOSE</span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl glass-tile text-[#8AA897] hover:text-[#D9FBE7] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Position Summary */}
        <div className="flex flex-col gap-2 p-3 rounded-xl glass-tile">
          <div className="flex justify-between items-center">
            <span className="text-[#8AA897]">Position:</span>
            <span
              className={`font-bold ${
                isLong ? "text-[#20F58A]" : "text-[#F05252]"
              }`}
            >
              {position.direction} {position.quantity} {position.symbol}
            </span>
          </div>

          <div className="flex justify-between items-center">
            <span className="text-[#8AA897]">Entry Price:</span>
            <span className="text-[#D9FBE7] font-mono-numbers">${position.entryPrice.toLocaleString()}</span>
          </div>

          <div className="flex justify-between items-center">
            <span className="text-[#8AA897]">Est. Exit Price:</span>
            <span className="text-[#D9FBE7] font-semibold font-mono-numbers">${exitPrice.toLocaleString()}</span>
          </div>

          <div className="flex justify-between items-center">
            <span className="text-[#8AA897]">Est. Exit Fee:</span>
            <span className="text-[#8AA897] font-mono-numbers">${estimatedFee.toFixed(4)}</span>
          </div>

          <div className="flex justify-between items-center pt-2 border-t border-[#20F58A]/15">
            <span className="text-[#D9FBE7] font-bold">Est. Net PnL:</span>
            <span
              className={`text-sm font-bold font-mono-numbers ${
                isProfit ? "text-[#20F58A]" : isLoss ? "text-[#F05252]" : "text-[#8AA897]"
              }`}
            >
              {isProfit ? "+" : ""}
              ${pnlCalc.netPnl.toFixed(2)} ({isProfit ? "+" : ""}
              {pnlCalc.pnlPercent.toFixed(2)}%)
            </span>
          </div>
        </div>

        <div className="text-[10px] text-[#8AA897] leading-tight">
          By confirming, this paper position will be settled into your demo wallet at the estimated exit price.
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            onClick={onClose}
            disabled={isLoading}
            className="py-2 px-3 rounded-xl glass-tile text-[#8AA897] hover:text-[#D9FBE7] font-semibold transition-colors"
          >
            Cancel
          </button>

          <button
            onClick={onConfirm}
            disabled={isLoading}
            className="py-2 px-3 rounded-xl bg-[#F05252] hover:bg-[#E03A3A] text-white font-bold tracking-wider shadow-[0_0_12px_rgba(240,82,82,0.4)] active:scale-[0.98] transition-all flex items-center justify-center gap-1.5"
          >
            {isLoading ? (
              <span>CLOSING...</span>
            ) : (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>CONFIRM CLOSE</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
