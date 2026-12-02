/**
 * APEX PRIME — Engine Settings View Component
 * Clean, engine-specific configuration: lot size, order type, long/short toggles, and risk limits
 */

import React, { useState } from "react";
import { Sliders, ShieldCheck, Check } from "lucide-react";
import { EngineConfig } from "../server/analysis/types.ts";

interface SettingsViewProps {
  config: EngineConfig;
  onUpdateConfig: (cfg: Partial<EngineConfig>) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ config, onUpdateConfig }) => {
  const [lotSize, setLotSize] = useState(String(config.manualLotSize || 1));
  const [orderType, setOrderType] = useState<"MARKET" | "LIMIT">(config.orderType || "MARKET");
  const [longEnabled, setLongEnabled] = useState(config.longEnabled);
  const [shortEnabled, setShortEnabled] = useState(config.shortEnabled);
  const [chaosMode, setChaosMode] = useState(config.chaosModeEnabled);
  const [leverage, setLeverage] = useState(String(config.demoLeverage || 10));
  const [maxSpread, setMaxSpread] = useState(String(config.maxSpreadBps || 15));
  const [isSaved, setIsSaved] = useState(false);

  const handleSave = () => {
    const qty = Math.max(1, parseFloat(lotSize) || 1);
    const lev = Math.max(1, Math.min(100, parseFloat(leverage) || 10));
    const spread = Math.max(1, parseFloat(maxSpread) || 15);

    onUpdateConfig({
      manualLotSize: qty,
      orderType,
      longEnabled,
      shortEnabled,
      chaosModeEnabled: chaosMode,
      demoLeverage: lev,
      maxSpreadBps: spread,
    });

    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2000);
  };

  return (
    <div className="flex flex-col px-2.5 pt-2.5 gap-2.5 font-mono text-[11px] pb-24">
      {/* Title */}
      <div className="glass-card rounded-2xl px-3.5 py-2.5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-[#20F58A]" />
          <h3 className="font-bold text-xs text-[#D9FBE7]">APEX ENGINE SETTINGS</h3>
        </div>
        <span className="text-[9px] text-[#8AA897] px-2 py-0.5 rounded-full bg-white/5 border border-white/10">
          Paper Execution Config
        </span>
      </div>

      {/* Sizing & Execution */}
      <div className="p-3.5 rounded-2xl glass-card flex flex-col gap-3">
        <span className="font-bold text-xs text-[#20F58A]">Position Sizing & Execution</span>

        <div className="flex flex-col gap-1">
          <label className="text-[10px] text-[#8AA897]">
            Exact Manual Lot Size (Contracts):
          </label>
          <input
            type="number"
            value={lotSize}
            onChange={(e) => setLotSize(e.target.value)}
            min="1"
            className="w-full px-3 py-2 rounded-xl glass-tile text-[#D9FBE7] font-bold focus:outline-none focus:border-[#20F58A]/50"
          />
          <span className="text-[9px] text-[#8AA897]">
            Never rounded up. The simulated order uses exactly this contract quantity.
          </span>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-[10px] text-[#8AA897]">Simulated Order Type:</label>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => setOrderType("MARKET")}
              className={`py-2 px-3 rounded-xl font-bold transition-all ${
                orderType === "MARKET"
                  ? "bg-[#20F58A]/20 text-[#20F58A] border border-[#20F58A]/40 shadow-[0_0_10px_rgba(32,245,138,0.16)]"
                  : "glass-tile text-[#8AA897] hover:text-[#D9FBE7]"
              }`}
            >
              MARKET (Bid/Ask)
            </button>
            <button
              onClick={() => setOrderType("LIMIT")}
              className={`py-2 px-3 rounded-xl font-bold transition-all ${
                orderType === "LIMIT"
                  ? "bg-[#20F58A]/20 text-[#20F58A] border border-[#20F58A]/40 shadow-[0_0_10px_rgba(32,245,138,0.16)]"
                  : "glass-tile text-[#8AA897] hover:text-[#D9FBE7]"
              }`}
            >
              LIMIT (Target Entry)
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-[10px] text-[#8AA897]">Simulated Leverage (Margin calc):</label>
          <input
            type="number"
            value={leverage}
            onChange={(e) => setLeverage(e.target.value)}
            min="1"
            max="100"
            className="w-full px-3 py-2 rounded-xl glass-tile text-[#D9FBE7] focus:outline-none focus:border-[#20F58A]/50"
          />
        </div>
      </div>

      {/* Direction & Chaos Mode */}
      <div className="p-3.5 rounded-2xl glass-card flex flex-col gap-3">
        <span className="font-bold text-xs text-[#20F58A]">Strategy Controls</span>

        <div className="flex items-center justify-between">
          <div>
            <span className="font-semibold text-[#D9FBE7] block">Long Entries Allowed</span>
            <span className="text-[9px] text-[#8AA897]">Allow BUY signals to trigger paper entries</span>
          </div>
          <input
            type="checkbox"
            checked={longEnabled}
            onChange={(e) => setLongEnabled(e.target.checked)}
            className="w-4 h-4 accent-[#20F58A]"
          />
        </div>

        <div className="flex items-center justify-between border-t border-[#20F58A]/10 pt-2.5">
          <div>
            <span className="font-semibold text-[#D9FBE7] block">Short Entries Allowed</span>
            <span className="text-[9px] text-[#8AA897]">Allow SELL signals to trigger paper entries</span>
          </div>
          <input
            type="checkbox"
            checked={shortEnabled}
            onChange={(e) => setShortEnabled(e.target.checked)}
            className="w-4 h-4 accent-[#20F58A]"
          />
        </div>

        <div className="flex items-center justify-between border-t border-[#20F58A]/10 pt-2.5">
          <div>
            <span className="font-semibold text-[#D9FBE7] block">Chaos Regime Gate</span>
            <span className="text-[9px] text-[#8AA897]">
              Adds strict threshold buffer (+8 pts) during high volatility
            </span>
          </div>
          <input
            type="checkbox"
            checked={chaosMode}
            onChange={(e) => setChaosMode(e.target.checked)}
            className="w-4 h-4 accent-[#20F58A]"
          />
        </div>

        <div className="flex flex-col gap-1 border-t border-[#20F58A]/10 pt-2.5">
          <label className="text-[10px] text-[#8AA897]">Max Allowed Spread (bps):</label>
          <input
            type="number"
            value={maxSpread}
            onChange={(e) => setMaxSpread(e.target.value)}
            min="1"
            max="100"
            className="w-full px-3 py-2 rounded-xl glass-tile text-[#D9FBE7] focus:outline-none focus:border-[#20F58A]/50"
          />
        </div>
      </div>

      {/* No API keys needed note */}
      <div className="p-3 rounded-2xl glass-card flex items-start gap-2.5 text-[10px]">
        <ShieldCheck className="w-4 h-4 text-[#20F58A] shrink-0 mt-0.5" />
        <span className="text-[#8AA897] leading-relaxed">
          No Delta API key, API secret, or IP whitelist needed. All market analysis runs against Delta Exchange India's free public market feed.
        </span>
      </div>

      {/* Save Button */}
      <button
        onClick={handleSave}
        className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#20F58A] to-[#0EA765] hover:brightness-110 text-[#050806] font-bold text-xs flex items-center justify-center gap-1.5 shadow-[0_0_16px_rgba(32,245,138,0.32)] transition-all active:scale-[0.99]"
      >
        {isSaved ? (
          <>
            <Check className="w-4 h-4 text-[#050806]" />
            <span>SETTINGS SAVED</span>
          </>
        ) : (
          <span>SAVE CONFIGURATION</span>
        )}
      </button>
    </div>
  );
};
