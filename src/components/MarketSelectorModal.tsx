/**
 * APEX PRIME — Market Selector Modal Component
 * Full-height mobile drawer with live Delta India products search, filters, and support badges
 */

import React, { useState, useMemo } from "react";
import { X, Search, ShieldCheck, ShieldAlert, Check } from "lucide-react";
import { DeltaProduct } from "../server/analysis/types.ts";

interface MarketSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: DeltaProduct[];
  selectedSymbol: string;
  onSelect: (symbol: string) => void;
  isLoading: boolean;
}

export const MarketSelectorModal: React.FC<MarketSelectorModalProps> = ({
  isOpen,
  onClose,
  products,
  selectedSymbol,
  onSelect,
  isLoading,
}) => {
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState<"all" | "perpetual" | "futures" | "options">("all");

  const filtered = useMemo(() => {
    let list = products;

    // Filter by type
    if (filterType === "perpetual") {
      list = list.filter((p) => p.contract_type?.includes("perpetual"));
    } else if (filterType === "futures") {
      list = list.filter((p) => p.contract_type === "futures");
    } else if (filterType === "options") {
      list = list.filter((p) => p.contract_type?.includes("option") || p.contract_type?.includes("move"));
    }

    // Filter by search query
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.symbol.toLowerCase().includes(q) ||
          p.underlying_asset?.symbol?.toLowerCase().includes(q) ||
          p.contract_type?.toLowerCase().includes(q)
      );
    }

    return list;
  }, [products, search, filterType]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end sm:justify-center sm:items-center bg-black/75 backdrop-blur-md animate-in fade-in duration-150">
      <div className="w-full sm:max-w-md h-[88vh] sm:h-[80vh] flex flex-col rounded-t-3xl sm:rounded-2xl glass-card shadow-2xl font-mono text-[11px] overflow-hidden">
        {/* Drawer Header */}
        <div className="flex items-center justify-between px-3.5 py-3 border-b border-[#20F58A]/15 bg-[#050A07]/60">
          <div className="flex items-center gap-2">
            <span className="font-bold text-xs text-[#D9FBE7]">SELECT DELTA INDIA MARKET</span>
            <span className="text-[9px] px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-[#8AA897]">
              {products.length} listed
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl glass-tile text-[#8AA897] hover:text-[#D9FBE7] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search Bar */}
        <div className="p-3 border-b border-[#20F58A]/15 bg-[#070F0A]/55 flex flex-col gap-2">
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-[#8AA897] absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search symbol, BTC, ETH, SOL, perp..."
              className="w-full pl-8 pr-3 py-2 rounded-xl glass-tile focus:border-[#20F58A]/50 focus:outline-none text-[#D9FBE7] placeholder:text-[#8AA897]/50 text-xs"
            />
          </div>

          {/* Type Category Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto text-[10px]">
            {[
              { id: "all", label: "All Products" },
              { id: "perpetual", label: "Perpetuals" },
              { id: "futures", label: "Futures" },
              { id: "options", label: "Options" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterType(tab.id as any)}
                className={`px-2.5 py-1 rounded-xl transition-all whitespace-nowrap ${
                  filterType === tab.id
                    ? "bg-[#20F58A]/20 text-[#20F58A] font-bold border border-[#20F58A]/40 shadow-[0_0_8px_rgba(32,245,138,0.15)]"
                    : "text-[#8AA897] hover:text-[#D9FBE7] glass-tile"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Product List */}
        <div className="flex-1 overflow-y-auto p-2.5 flex flex-col gap-2">
          {isLoading && products.length === 0 ? (
            <div className="p-6 text-center text-[#8AA897]">Loading Delta India product catalogue...</div>
          ) : filtered.length === 0 ? (
            <div className="p-6 text-center text-[#8AA897]">No matching contracts found.</div>
          ) : (
            filtered.map((prod) => {
              const isSelected = prod.symbol === selectedSymbol;

              return (
                <div
                  key={prod.id}
                  onClick={() => onSelect(prod.symbol)}
                  className={`p-3 rounded-2xl border transition-all cursor-pointer flex flex-col gap-1 ${
                    isSelected
                      ? "bg-[#20F58A]/12 border-[#20F58A]/50 shadow-[0_0_12px_rgba(32,245,138,0.15)]"
                      : "glass-tile hover:border-[#20F58A]/35"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-[#D9FBE7]">{prod.symbol}</span>
                      <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-[#8AA897]">
                        {prod.contract_type?.replace("_", " ")}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {prod.isPaperSupported ? (
                        <span className="flex items-center gap-1 text-[8px] font-bold text-[#20F58A] bg-[#20F58A]/10 px-2 py-0.5 rounded-full border border-[#20F58A]/30">
                          <ShieldCheck className="w-2.5 h-2.5" /> READY
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-[8px] font-bold text-[#EAB308] bg-[#EAB308]/10 px-2 py-0.5 rounded-full border border-[#EAB308]/30">
                          <ShieldAlert className="w-2.5 h-2.5" /> DATA ONLY
                        </span>
                      )}

                      {isSelected && <Check className="w-3.5 h-3.5 text-[#20F58A]" />}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[9px] text-[#8AA897]">
                    <span>
                      Settle: <strong className="text-[#D9FBE7]">{prod.settling_asset?.symbol}</strong> • Tick:{" "}
                      {prod.tick_size}
                    </span>
                    <span>Min Lot: {prod.minimum_order_size}</span>
                  </div>

                  {!prod.isPaperSupported && (
                    <div className="text-[8px] text-[#EAB308]/80 font-mono mt-0.5">
                      {prod.unsupportedReason}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
