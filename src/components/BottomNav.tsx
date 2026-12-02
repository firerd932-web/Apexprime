/**
 * APEX PRIME — Bottom Navigation Component
 * Mobile-first sticky bottom navigation with 5 primary views
 */

import React from "react";
import { LayoutDashboard, Layers, History, Wallet, Settings } from "lucide-react";
import { NavTab } from "../store/useApexStore.ts";

interface BottomNavProps {
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
  openPositionsCount: number;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onChangeTab,
  openPositionsCount,
}) => {
  const tabs: { id: NavTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    {
      id: "dashboard",
      label: "Terminal",
      icon: <LayoutDashboard className="w-4 h-4" />,
      badge: openPositionsCount > 0 ? openPositionsCount : undefined,
    },
    {
      id: "markets",
      label: "Markets",
      icon: <Layers className="w-4 h-4" />,
    },
    {
      id: "trades",
      label: "History",
      icon: <History className="w-4 h-4" />,
    },
    {
      id: "wallet",
      label: "Wallet",
      icon: <Wallet className="w-4 h-4" />,
    },
    {
      id: "settings",
      label: "Engine",
      icon: <Settings className="w-4 h-4" />,
    },
  ];

  return (
    <div className="fixed bottom-2 left-0 right-0 z-40 px-2.5 max-w-md mx-auto pointer-events-none">
      <nav className="pointer-events-auto glass-card rounded-2xl px-1.5 py-1.5 flex items-center justify-around font-mono border border-[#20F58A]/25 shadow-[0_10px_30px_rgba(0,0,0,0.85)]">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              onClick={() => onChangeTab(tab.id)}
              className={`flex flex-col items-center justify-center py-1.5 px-2.5 rounded-xl transition-all relative min-w-[56px] ${
                isActive
                  ? "bg-[#20F58A]/15 text-[#20F58A] border border-[#20F58A]/35 shadow-[0_0_14px_rgba(32,245,138,0.18)]"
                  : "text-[#8AA897] hover:text-[#D9FBE7] border border-transparent"
              }`}
            >
              <div className="relative">
                {tab.icon}
                {tab.badge !== undefined && (
                  <span className="absolute -top-1.5 -right-2 w-3.5 h-3.5 bg-[#20F58A] text-[#050806] text-[8px] font-bold rounded-full flex items-center justify-center shadow-[0_0_6px_#20F58A]">
                    {tab.badge}
                  </span>
                )}
              </div>
              <span className={`text-[9px] mt-0.5 tracking-tight ${isActive ? "font-bold" : "font-medium"}`}>
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
