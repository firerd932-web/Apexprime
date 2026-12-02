/**
 * APEX PRIME — Wallet View Component
 * Detailed demo wallet breakdown, margin reserve, fee tracking, and balance reset
 */

import React, { useState } from "react";
import { Wallet, RotateCcw, AlertTriangle, ShieldCheck } from "lucide-react";
import { DemoWallet, PaperPosition } from "../server/analysis/types.ts";

interface WalletViewProps {
  wallet?: DemoWallet;
  openPositions?: PaperPosition[];
  onResetWallet: (startingBalance: number) => Promise<any>;
}

export const WalletView: React.FC<WalletViewProps> = ({
  wallet,
  openPositions = [],
  onResetWallet,
}) => {
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [customBalance, setCustomBalance] = useState("1000");
  const [resetError, setResetError] = useState("");
  const [isResetting, setIsResetting] = useState(false);

  const equity = wallet?.equity ?? 1000;
  const cashBalance = wallet?.cashBalance ?? 1000;
  const availableMargin = wallet?.availableMargin ?? 1000;
  const reservedMargin = wallet?.reservedMargin ?? 0;
  const unrealizedPnl = wallet?.unrealizedPnl ?? 0;
  const realizedPnl = wallet?.realizedPnl ?? 0;
  const totalFees = wallet?.totalFees ?? 0;

  const handleConfirmReset = async () => {
    setIsResetting(true);
    setResetError("");
    try {
      const amount = parseFloat(customBalance);
      if (isNaN(amount) || amount <= 0) {
        setResetError("Please enter a valid positive balance");
        return;
      }
      const res = await onResetWallet(amount);
      if (res?.error) {
        setResetError(res.error);
      } else {
        setIsResetModalOpen(false);
      }
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="flex flex-col px-2.5 pt-2.5 gap-2.5 font-mono text-[11px] pb-24">
      {/* Overview Card */}
      <div className="p-4 rounded-2xl glass-card flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#20F58A]/12 border border-[#20F58A]/35 flex items-center justify-center text-[#20F58A] shadow-[0_0_12px_rgba(32,245,138,0.16)]">
              <Wallet className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] text-[#8AA897] block">TOTAL DEMO EQUITY</span>
              <span className="text-xl font-bold text-[#D9FBE7] font-mono-numbers">${equity.toFixed(2)}</span>
            </div>
          </div>

          <span className="text-[9px] px-2.5 py-0.5 rounded-full bg-[#20F58A]/10 text-[#20F58A] border border-[#20F58A]/30 font-semibold">
            {wallet?.currency || "USDT"}
          </span>
        </div>

        {/* Ledger Breakdown */}
        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#20F58A]/15">
          <div className="glass-tile rounded-xl p-2 flex flex-col">
            <span className="text-[9px] text-[#8AA897]">Cash Balance</span>
            <span className="text-[#D9FBE7] font-semibold font-mono-numbers">${cashBalance.toFixed(2)}</span>
          </div>

          <div className="glass-tile rounded-xl p-2 flex flex-col text-right">
            <span className="text-[9px] text-[#8AA897]">Available Margin</span>
            <span className="text-[#20F58A] font-semibold font-mono-numbers">${availableMargin.toFixed(2)}</span>
          </div>

          <div className="glass-tile rounded-xl p-2 flex flex-col">
            <span className="text-[9px] text-[#8AA897]">Reserved Margin</span>
            <span className="text-[#8AA897] font-mono-numbers">${reservedMargin.toFixed(2)}</span>
          </div>

          <div className="glass-tile rounded-xl p-2 flex flex-col text-right">
            <span className="text-[9px] text-[#8AA897]">Unrealized PnL</span>
            <span
              className={`font-semibold font-mono-numbers ${
                unrealizedPnl > 0 ? "text-[#20F58A]" : unrealizedPnl < 0 ? "text-[#F05252]" : "text-[#8AA897]"
              }`}
            >
              {unrealizedPnl > 0 ? "+" : ""}
              ${unrealizedPnl.toFixed(2)}
            </span>
          </div>

          <div className="glass-tile rounded-xl p-2 flex flex-col">
            <span className="text-[9px] text-[#8AA897]">Realized PnL</span>
            <span
              className={`font-semibold font-mono-numbers ${
                realizedPnl > 0 ? "text-[#20F58A]" : realizedPnl < 0 ? "text-[#F05252]" : "text-[#8AA897]"
              }`}
            >
              {realizedPnl > 0 ? "+" : ""}
              ${realizedPnl.toFixed(2)}
            </span>
          </div>

          <div className="glass-tile rounded-xl p-2 flex flex-col text-right">
            <span className="text-[9px] text-[#8AA897]">Total Fees Paid</span>
            <span className="text-[#8AA897] font-mono-numbers">${totalFees.toFixed(4)}</span>
          </div>
        </div>
      </div>

      {/* Safety Notice */}
      <div className="p-3 rounded-2xl glass-card flex items-start gap-2.5 text-[10px]">
        <ShieldCheck className="w-4 h-4 text-[#20F58A] shrink-0 mt-0.5" />
        <span className="text-[#8AA897] leading-relaxed">
          This demo ledger is completely isolated on your private server. No real funds or Delta Exchange account connections are used.
        </span>
      </div>

      {/* Reset Balance Action */}
      <div className="p-3.5 rounded-2xl glass-card flex items-center justify-between gap-3">
        <div>
          <span className="font-bold text-[#D9FBE7] block">Reset Demo Wallet</span>
          <span className="text-[10px] text-[#8AA897]">
            Reset starting equity (requires no active open positions)
          </span>
        </div>

        <button
          onClick={() => setIsResetModalOpen(true)}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F05252]/12 border border-[#F05252]/35 text-[#F05252] hover:bg-[#F05252]/20 font-semibold transition-colors shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset</span>
        </button>
      </div>

      {/* Reset Confirmation Modal */}
      {isResetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-150">
          <div className="w-full max-w-sm rounded-2xl glass-card p-4 flex flex-col gap-3 font-mono text-[11px] shadow-2xl">
            <div className="flex items-center gap-2 text-[#D9FBE7] font-bold">
              <AlertTriangle className="w-4 h-4 text-[#EAB308]" />
              <span>Reset Demo Wallet Balance</span>
            </div>

            <p className="text-[#8AA897] text-[10px]">
              Set your preferred starting demo balance in USDT. All previous demo history will be cleared.
            </p>

            <div className="flex flex-col gap-1">
              <label className="text-[10px] text-[#8AA897]">Starting Demo Balance (USDT):</label>
              <input
                type="number"
                value={customBalance}
                onChange={(e) => setCustomBalance(e.target.value)}
                min="100"
                step="100"
                className="w-full px-3 py-2 rounded-xl glass-tile text-[#D9FBE7] font-bold focus:outline-none focus:border-[#20F58A]/50"
              />
            </div>

            {resetError && (
              <div className="p-2.5 rounded-xl bg-[#F05252]/10 border border-[#F05252]/30 text-[#F05252] text-[10px]">
                {resetError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={() => setIsResetModalOpen(false)}
                className="py-2 px-3 rounded-xl glass-tile text-[#8AA897] hover:text-[#D9FBE7]"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmReset}
                disabled={isResetting}
                className="py-2 px-3 rounded-xl bg-[#F05252] hover:bg-[#E03A3A] text-white font-bold shadow-[0_0_12px_rgba(240,82,82,0.35)]"
              >
                {isResetting ? "Resetting..." : "Confirm Reset"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
