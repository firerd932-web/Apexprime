/**
 * APEX PRIME — Express API Router
 * Pure public Delta data and local paper trading endpoints
 */

import { Router, Request, Response } from "express";
import { DeltaMarketDataAdapter } from "../analysis/DeltaMarketDataAdapter.ts";
import { AnalysisCoordinator } from "../analysis/index.ts";
import { PaperExecutionAdapter } from "../paper/PaperExecutionAdapter.ts";
import { AuditLogger } from "../analysis/AuditLogger.ts";

export const apiRouter = Router();

// 1. Markets Catalogue (Fully paginated from Delta India)
apiRouter.get("/markets", async (_req: Request, res: Response) => {
  try {
    const products = await DeltaMarketDataAdapter.fetchAllProducts();
    res.json({ success: true, count: products.length, products });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 2. Historical Candles
apiRouter.get("/candles", async (req: Request, res: Response) => {
  try {
    const symbol = String(req.query.symbol || "BTCUSD");
    const resolution = String(req.query.resolution || "1m");
    const limit = parseInt(String(req.query.limit || "100"), 10);

    const candles = await DeltaMarketDataAdapter.fetchHistoricalCandles(symbol, resolution, limit);
    res.json({ success: true, symbol, resolution, candles });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 3. Engine State & Status
apiRouter.get("/state", (_req: Request, res: Response) => {
  const coordinator = AnalysisCoordinator.getInstance();
  res.json({ success: true, state: coordinator.getState() });
});

apiRouter.get("/market-data/status", (_req: Request, res: Response) => {
  const coordinator = AnalysisCoordinator.getInstance();
  const state = coordinator.getState();
  res.json({
    success: true,
    engineState: state.engineState,
    feedHealth: state.feedHealth,
    symbol: state.symbol,
    timeframe: state.timeframe,
    latestPrice: state.latestPrice,
  });
});

// 4. Engine Controls
apiRouter.post("/engine/start", async (_req: Request, res: Response) => {
  try {
    const coordinator = AnalysisCoordinator.getInstance();
    const result = await coordinator.startEngine();
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

apiRouter.post("/engine/stop", (_req: Request, res: Response) => {
  try {
    const coordinator = AnalysisCoordinator.getInstance();
    const result = coordinator.stopEngine();
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

apiRouter.post("/engine/select-market", async (req: Request, res: Response) => {
  try {
    const { symbol, timeframe } = req.body;
    if (!symbol) {
      return res.status(400).json({ success: false, message: "Symbol is required" });
    }
    const coordinator = AnalysisCoordinator.getInstance();
    await coordinator.selectMarket(symbol, timeframe);
    res.json({ success: true, symbol, timeframe });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

apiRouter.post("/engine/config", (req: Request, res: Response) => {
  try {
    const coordinator = AnalysisCoordinator.getInstance();
    coordinator.updateConfig(req.body);
    res.json({ success: true, config: coordinator.getState().config });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 5. Paper Wallet & Positions
apiRouter.get("/paper/wallet", (_req: Request, res: Response) => {
  res.json({ success: true, wallet: PaperExecutionAdapter.getWallet() });
});

apiRouter.post("/paper/reset", (req: Request, res: Response) => {
  const startingBalance = parseFloat(req.body.startingBalance || "1000") || 1000;
  const result = PaperExecutionAdapter.resetWallet(startingBalance);
  if (!result.success) {
    return res.status(400).json(result);
  }
  res.json({ success: true, wallet: PaperExecutionAdapter.getWallet() });
});

apiRouter.get("/paper/positions", (_req: Request, res: Response) => {
  res.json({ success: true, positions: PaperExecutionAdapter.getOpenPositions() });
});

apiRouter.get("/paper/trades", (_req: Request, res: Response) => {
  res.json({ success: true, trades: PaperExecutionAdapter.getTradeHistory() });
});

// 6. Manual Close Action (Explicit user confirmation required)
apiRouter.post("/paper/positions/:id/manual-close", async (req: Request, res: Response) => {
  try {
    const positionId = req.params.id;
    const coordinator = AnalysisCoordinator.getInstance();
    const state = coordinator.getState();

    if (!state.product) {
      return res.status(400).json({ success: false, error: "Product metadata not loaded" });
    }

    const result = PaperExecutionAdapter.manualClosePosition(
      positionId,
      state.product,
      state.latestPrice,
      state.orderBookMetrics
    );

    if (!result.success) {
      return res.status(400).json(result);
    }

    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 7. Cancel Pending Order
apiRouter.post("/paper/orders/:id/cancel", (req: Request, res: Response) => {
  const success = PaperExecutionAdapter.cancelPendingOrder(req.params.id, "User cancelled");
  res.json({ success });
});

// 8. Audit Logs
apiRouter.get("/audit", (req: Request, res: Response) => {
  const limit = parseInt(String(req.query.limit || "50"), 10);
  const symbol = req.query.symbol ? String(req.query.symbol) : undefined;
  res.json({ success: true, entries: AuditLogger.getEntries(limit, symbol) });
});
