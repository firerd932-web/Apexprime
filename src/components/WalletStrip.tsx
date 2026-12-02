/**
 * APEX PRIME — Wallet Strip Component
 * Shows live demo equity, available margin, and unrealized PnL
 */

import React from "react";
import { DemoWallet } from "../server/analysis/types.ts";

interface WalletStripProps {
  wallet?: DemoWallet;
}

export const WalletStrip: React.FC<WalletStripProps> = ({ wallet }) => {
  const equity = wallet?.equity ?? 1000;
  const availableMargin = wallet?.availableMargin ?? 1000;
  const unrealizedPnl = wallet?.unrealizedPnl ?? 0;
  const isProfit = unrealizedPnl > 0;
  const isLoss = unrealizedPnl < 0;

  return (
    <div className="glass-card rounded-2xl p-2 grid grid-cols-3 gap-2 text-[11px] font-mono">
      <div className="glass-tile rounded-xl px-2.5 py-1.5 flex flex-col">
        <span className="text-[8.5px] text-[#8AA897] uppercase tracking-wider">Equity</span>
        <span className="text-[#D9FBE7] font-bold font-mono-numbers mt-0.5">${equity.toFixed(2)}</span>
      </div>

      <div className="glass-tile rounded-xl px-2.5 py-1.5 flex flex-col">
        <span className="text-[8.5px] text-[#8AA897] uppercase tracking-wider">Avail Margin</span>
        <span className="text-[#D9FBE7]/90 font-medium font-mono-numbers mt-0.5">${availableMargin.toFixed(2)}</span>
      </div>

      <div className="glass-tile rounded-xl px-2.5 py-1.5 flex flex-col items-end">
        <span className="text-[8.5px] text-[#8AA897] uppercase tracking-wider">Unreal. PnL</span>
        <span
          className={`font-bold font-mono-numbers mt-0.5 ${
            isProfit ? "text-[#20F58A]" : isLoss ? "text-[#F05252]" : "text-[#8AA897]"
          }`}
        >
          {isProfit ? "+" : ""}
          ${unrealizedPnl.toFixed(2)}
        </span>
      </div>
    </div>
  );
};
