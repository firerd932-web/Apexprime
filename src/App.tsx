/**
 * APEX PRIME — Standalone Paper Trading Terminal
 * Mobile-first hacker-green terminal for Delta Exchange India derivatives
 */

import React from "react";
import { useApexEngine } from "./store/useApexStore.ts";
import { HeaderStatus } from "./components/HeaderStatus.tsx";
import { WalletStrip } from "./components/WalletStrip.tsx";
import { EngineControls } from "./components/EngineControls.tsx";
import { ChartPanel } from "./components/ChartPanel.tsx";
import { SignalDecisionStrip } from "./components/SignalDecisionStrip.tsx";
import { PressureCards } from "./components/PressureCards.tsx";
import { FlowDeltaTable } from "./components/FlowDeltaTable.tsx";
import { OrderBookPanel } from "./components/OrderBookPanel.tsx";
import { PaperPositionCard } from "./components/PaperPositionCard.tsx";
import { ManualCloseModal } from "./components/ManualCloseModal.tsx";
import { NewsPanel } from "./components/NewsPanel.tsx";
import { MarketSelectorModal } from "./components/MarketSelectorModal.tsx";
import { AuditLogDrawer } from "./components/AuditLogDrawer.tsx";
import { BottomNav } from "./components/BottomNav.tsx";
import { MarketsView } from "./components/MarketsView.tsx";
import { TradesView } from "./components/TradesView.tsx";
import { WalletView } from "./components/WalletView.tsx";
import { SettingsView } from "./components/SettingsView.tsx";

export default function App() {
  const {
    state,
    products,
    activeTab,
    setActiveTab,
    chartMode,
    setChartMode,
    isMarketSelectorOpen,
    setMarketSelectorOpen,
    targetClosePosition,
    setTargetClosePosition,
    isAuditDrawerOpen,
    setAuditDrawerOpen,
    auditLogs,
    isLoadingMarkets,
    isActionLoading,
    startEngine,
    stopEngine,
    selectMarket,
    setTimeframe,
    updateConfig,
    manualClosePosition,
    cancelPendingOrder,
    resetWallet,
    fetchAuditLogs,
  } = useApexEngine();

  const openPosition = state?.openPositions?.[0];
  const pendingOrders = state?.pendingOrders || [];

  return (
    <div className="min-h-screen bg-transparent text-[#D9FBE7] flex flex-col max-w-md mx-auto relative">
      {/* 1. Sticky Glassy Title Bar: APEX ENGINE */}
      <HeaderStatus
        state={state}
        onOpenAudit={() => {
          fetchAuditLogs();
          setAuditDrawerOpen(true);
        }}
      />

      {/* 2. Primary Content Views */}
      <main className="flex-1 flex flex-col">
        {activeTab === "dashboard" && (
          <div className="flex flex-col gap-2.5 px-2.5 pt-1 pb-24">
            {/* Engine Controls (START/STOP on top, Market & Timeframe below) */}
            <EngineControls
              state={state}
              onOpenMarketSelector={() => setMarketSelectorOpen(true)}
              onSelectTimeframe={setTimeframe}
              onStartEngine={startEngine}
              onStopEngine={stopEngine}
              isActionLoading={isActionLoading}
            />

            {/* Compact Wallet Summary Strip */}
            <WalletStrip wallet={state?.wallet} />

            {/* Live Chart: Delta Native (lightweight-charts) + TradingView toggle */}
            <ChartPanel
              mode={chartMode}
              onModeChange={setChartMode}
              candles={state?.candles || []}
              symbol={state?.symbol || "BTCUSD"}
              tickSize={state?.product?.tick_size}
              timeframe={state?.timeframe || "1m"}
              ticker={state?.ticker || null}
              latestPrice={state?.latestPrice || 0}
              position={openPosition}
            />

            {/* APEX Deterministic Decision Strip */}
            <SignalDecisionStrip
              decision={state?.entryDecision}
              engineState={state?.engineState || "IDLE"}
            />

            {/* Active Position Card with alerts & prominent MANUAL CLOSE */}
            <PaperPositionCard
              position={openPosition}
              pendingOrders={pendingOrders}
              onManualClose={(pos) => setTargetClosePosition(pos)}
              onCancelPending={cancelPendingOrder}
            />

            {/* Estimated Buy/Sell Pressure Scores & CVD */}
            <PressureCards
              scores={state?.pressureScores}
              flowState={state?.flowState}
            />

            {/* Rolling 5s, 15s, 1m, 5m Order Flow Delta Table */}
            <FlowDeltaTable flowState={state?.flowState} />

            {/* Resting L2 Book Depth & Imbalance */}
            <OrderBookPanel
              metrics={state?.orderBookMetrics}
              orderBookState={state?.orderBookState}
            />

            {/* Official Macro & Protocol News Gate */}
            <NewsPanel
              newsGate={state?.newsGate}
              engineState={state?.engineState || "IDLE"}
            />
          </div>
        )}

        {activeTab === "markets" && (
          <MarketsView
            products={products}
            selectedSymbol={state?.symbol || "BTCUSD"}
            onSelectMarket={(sym) => {
              selectMarket(sym);
              setActiveTab("dashboard");
            }}
            isLoading={isLoadingMarkets}
          />
        )}

        {activeTab === "trades" && <TradesView />}

        {activeTab === "wallet" && (
          <WalletView
            wallet={state?.wallet}
            openPositions={state?.openPositions}
            onResetWallet={resetWallet}
          />
        )}

        {activeTab === "settings" && state?.config && (
          <SettingsView
            config={state.config}
            onUpdateConfig={updateConfig}
          />
        )}
      </main>

      {/* 4. Bottom Sticky Navigation */}
      <BottomNav
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        openPositionsCount={state?.openPositions?.length || 0}
      />

      {/* 5. Modals & Drawers */}
      <MarketSelectorModal
        isOpen={isMarketSelectorOpen}
        onClose={() => setMarketSelectorOpen(false)}
        products={products}
        selectedSymbol={state?.symbol || "BTCUSD"}
        onSelect={(sym) => selectMarket(sym)}
        isLoading={isLoadingMarkets}
      />

      <ManualCloseModal
        position={targetClosePosition}
        product={state?.product || null}
        latestPrice={state?.latestPrice || 0}
        obMetrics={state?.orderBookMetrics}
        onConfirm={() => {
          if (targetClosePosition) {
            manualClosePosition(targetClosePosition.id);
          }
        }}
        onClose={() => setTargetClosePosition(null)}
        isLoading={isActionLoading}
      />

      <AuditLogDrawer
        isOpen={isAuditDrawerOpen}
        onClose={() => setAuditDrawerOpen(false)}
        entries={auditLogs}
        onRefresh={fetchAuditLogs}
      />
    </div>
  );
}
