/**
 * APEX PRIME — Markets Tab View
 * Comprehensive searchable market catalogue for Delta Exchange India
 */

import React, { useState, useMemo } from "react";
import { Search, ShieldCheck, ShieldAlert, ArrowRight } from "lucide-react";
import { DeltaProduct } from "../server/analysis/types.ts";

interface MarketsViewProps {
  products: DeltaProduct[];
  selectedSymbol: string;
  onSelectMarket: (symbol: string) => void;
  isLoading: boolean;
}

export const MarketsView: React.FC<MarketsViewProps> = ({
  products,
  selectedSymbol,
  onSelectMarket,
  isLoading,
}) => {
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState<"all" | "perpetual" | "futures" | "options">("all");

  const filtered = useMemo(() => {
    let list = products;
    if (filterType === "perpetual") {
      list = list.filter((p) => p.contract_type?.includes("perpetual"));
    } else if (filterType === "futures") {
      list = list.filter((p) => p.contract_type === "futures");
    } else if (filterType === "options") {
      list = list.filter((p) => p.contract_type?.includes("option") || p.contract_type?.includes("move"));
    }

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.symbol.toLowerCase().includes(q) ||
          p.underlying_asset?.symbol?.toLowerCase().includes(q)
      );
    }
    return list;
  }, [products, search, filterType]);

  return (
    <div className="flex flex-col px-2.5 pt-2.5 gap-2.5 font-mono text-[11px] pb-24">
      {/* Search & Filter */}
      <div className="glass-card rounded-2xl p-3 flex flex-col gap-2.5">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#8AA897] absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search all Delta India contracts..."
            className="w-full pl-8 pr-3 py-2 rounded-xl glass-tile focus:border-[#20F58A]/50 focus:outline-none text-[#D9FBE7] text-xs placeholder:text-[#8AA897]/50"
          />
        </div>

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
                  : "glass-tile text-[#8AA897] hover:text-[#D9FBE7]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Contract List */}
      <div className="flex flex-col gap-2">
        {isLoading && products.length === 0 ? (
          <div className="p-8 text-center text-[#8AA897] glass-card rounded-2xl">
            Loading products catalogue...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-[#8AA897] glass-card rounded-2xl">
            No contracts found.
          </div>
        ) : (
          filtered.map((prod) => {
            const isSelected = prod.symbol === selectedSymbol;

            return (
              <div
                key={prod.id}
                onClick={() => onSelectMarket(prod.symbol)}
                className={`p-3 rounded-2xl border transition-all cursor-pointer flex flex-col gap-1.5 backdrop-blur-md ${
                  isSelected
                    ? "bg-[#20F58A]/12 border-[#20F58A]/50 shadow-[0_0_16px_rgba(32,245,138,0.15)]"
                    : "glass-card hover:border-[#20F58A]/35"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-[#D9FBE7]">{prod.symbol}</span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-[#8AA897]">
                      {prod.contract_type?.replace("_", " ")}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {prod.isPaperSupported ? (
                      <span className="flex items-center gap-1 text-[8px] font-bold text-[#20F58A] bg-[#20F58A]/10 px-2 py-0.5 rounded-full border border-[#20F58A]/30">
                        <ShieldCheck className="w-2.5 h-2.5" /> PAPER READY
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-[8px] font-bold text-[#EAB308] bg-[#EAB308]/10 px-2 py-0.5 rounded-full border border-[#EAB308]/30">
                        <ShieldAlert className="w-2.5 h-2.5" /> DATA ONLY
                      </span>
                    )}

                    <ArrowRight className="w-3.5 h-3.5 text-[#8AA897]" />
                  </div>
                </div>

                <div className="flex items-center justify-between text-[10px] text-[#8AA897]">
                  <span>
                    Settlement: <strong className="text-[#D9FBE7]">{prod.settling_asset?.symbol}</strong> • Tick:{" "}
                    {prod.tick_size}
                  </span>
                  <span>Min Order: {prod.minimum_order_size}</span>
                </div>

                {!prod.isPaperSupported && (
                  <div className="text-[9px] text-[#EAB308]/80 font-mono mt-0.5">
                    {prod.unsupportedReason}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
