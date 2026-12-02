/**
 * APEX PRIME — Frontend Central Store & Real-time Client State Bridge
 */

import { useState, useEffect, useCallback } from "react";
import {
  AnalysisCoordinatorState,
  DeltaProduct,
  PaperPosition,
  PaperOrder,
  AuditLogEntry,
  EngineConfig,
} from "../server/analysis/types.ts";

export type NavTab = "dashboard" | "markets" | "trades" | "wallet" | "settings";

export function useApexEngine() {
  const [state, setState] = useState<AnalysisCoordinatorState | null>(null);
  const [products, setProducts] = useState<DeltaProduct[]>([]);
  const [activeTab, setActiveTab] = useState<NavTab>("dashboard");
  const [chartMode, setChartMode] = useState<"native" | "tradingview">("native");
  const [isMarketSelectorOpen, setMarketSelectorOpen] = useState(false);
  const [targetClosePosition, setTargetClosePosition] = useState<PaperPosition | null>(null);
  const [isAuditDrawerOpen, setAuditDrawerOpen] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [isLoadingMarkets, setIsLoadingMarkets] = useState(false);
  const [isActionLoading, setIsActionLoading] = useState(false);

  // Fetch initial state & product catalogue
  const fetchState = useCallback(async () => {
    try {
      const res = await fetch("/api/state");
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.state) {
          setState(json.state);
        }
      }
    } catch (err) {
      console.warn("State fetch error:", err);
    }
  }, []);

  const fetchMarkets = useCallback(async () => {
    setIsLoadingMarkets(true);
    try {
      const res = await fetch("/api/markets");
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.products)) {
          setProducts(json.products);
        }
      }
    } catch (err) {
      console.warn("Markets fetch error:", err);
    } finally {
      setIsLoadingMarkets(false);
    }
  }, []);

  const fetchAuditLogs = useCallback(async () => {
    try {
      const res = await fetch("/api/audit?limit=60");
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.entries)) {
          setAuditLogs(json.entries);
        }
      }
    } catch {
      // Ignored
    }
  }, []);

  // Connect to live WebSocket stream
  useEffect(() => {
    fetchState();
    fetchMarkets();

    let ws: WebSocket | null = null;
    let reconnectTimeout: any = null;
    let isMounted = true;

    function connect() {
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const host = window.location.host;
      const wsUrl = `${protocol}//${host}/ws/market`;

      try {
        ws = new WebSocket(wsUrl);

        ws.onopen = () => {
          // Connected
        };

        ws.onmessage = (event) => {
          if (!isMounted) return;
          try {
            const msg = JSON.parse(event.data);
            if (msg.type === "state" && msg.data) {
              setState(msg.data);
            }
          } catch {
            // Ignored
          }
        };

        ws.onclose = () => {
          if (isMounted) {
            reconnectTimeout = setTimeout(connect, 2000);
          }
        };

        ws.onerror = () => {
          ws?.close();
        };
      } catch {
        if (isMounted) {
          reconnectTimeout = setTimeout(connect, 3000);
        }
      }
    }

    connect();

    // Fallback polling every 3 seconds to guarantee freshness
    const pollInterval = setInterval(() => {
      fetchState();
    }, 3000);

    return () => {
      isMounted = false;
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      clearInterval(pollInterval);
      if (ws) {
        ws.close();
      }
    };
  }, [fetchState, fetchMarkets]);

  // Actions
  const startEngine = async () => {
    setIsActionLoading(true);
    try {
      const res = await fetch("/api/engine/start", { method: "POST" });
      const json = await res.json();
      await fetchState();
      return json;
    } finally {
      setIsActionLoading(false);
    }
  };

  const stopEngine = async () => {
    setIsActionLoading(true);
    try {
      const res = await fetch("/api/engine/stop", { method: "POST" });
      const json = await res.json();
      await fetchState();
      return json;
    } finally {
      setIsActionLoading(false);
    }
  };

  const selectMarket = async (symbol: string, timeframe?: string) => {
    setIsActionLoading(true);
    try {
      const res = await fetch("/api/engine/select-market", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol, timeframe }),
      });
      const json = await res.json();
      await fetchState();
      setMarketSelectorOpen(false);
      return json;
    } finally {
      setIsActionLoading(false);
    }
  };

  const setTimeframe = async (timeframe: string) => {
    if (!state?.symbol) return;
    await selectMarket(state.symbol, timeframe);
  };

  const updateConfig = async (newConfig: Partial<EngineConfig>) => {
    try {
      const res = await fetch("/api/engine/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newConfig),
      });
      const json = await res.json();
      await fetchState();
      return json;
    } catch {
      // Ignored
    }
  };

  const manualClosePosition = async (positionId: string) => {
    setIsActionLoading(true);
    try {
      const res = await fetch(`/api/paper/positions/${positionId}/manual-close`, {
        method: "POST",
      });
      const json = await res.json();
      await fetchState();
      setTargetClosePosition(null);
      return json;
    } finally {
      setIsActionLoading(false);
    }
  };

  const cancelPendingOrder = async (orderId: string) => {
    try {
      await fetch(`/api/paper/orders/${orderId}/cancel`, { method: "POST" });
      await fetchState();
    } catch {
      // Ignored
    }
  };

  const resetWallet = async (startingBalance = 1000) => {
    try {
      const res = await fetch("/api/paper/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ startingBalance }),
      });
      const json = await res.json();
      await fetchState();
      return json;
    } catch {
      // Ignored
    }
  };

  return {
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
    fetchMarkets,
    fetchAuditLogs,
  };
}
