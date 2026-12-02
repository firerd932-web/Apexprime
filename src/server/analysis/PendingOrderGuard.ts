/**
 * APEX PRIME — Pending Order Guard
 * Manages invalidation rules for unfilled or partially filled pending paper entry orders
 */

import { PaperOrder, FeedHealthReport, DeltaProduct } from "./types.ts";

export class PendingOrderGuard {
  /**
   * Checks whether a pending entry order should be invalidated/cancelled
   */
  public static shouldCancelPending(
    order: PaperOrder,
    currentPrice: number,
    feedHealth: FeedHealthReport,
    product: DeltaProduct,
    isEngineRunning: boolean
  ): { shouldCancel: boolean; reason?: string } {
    if (order.status !== "PENDING" && order.status !== "CREATED") {
      return { shouldCancel: false };
    }

    if (!isEngineRunning) {
      return { shouldCancel: true, reason: "Engine stopped by user" };
    }

    if (feedHealth.overall === "DATA_UNSAFE" || feedHealth.overall === "DISCONNECTED") {
      return { shouldCancel: true, reason: `Market data feed unsafe (${feedHealth.overall})` };
    }

    if (product.state !== "live" || product.trading_status !== "operational") {
      return { shouldCancel: true, reason: "Product trading is no longer operational" };
    }

    // Timeout: if pending for more than 5 minutes without fill
    const ageMs = Date.now() - order.createdAt;
    if (ageMs > 5 * 60 * 1000) {
      return { shouldCancel: true, reason: "Pending entry order timed out after 5 minutes" };
    }

    // Price run-away: if price ran away more than 1% from target price
    if (order.targetPrice && order.targetPrice > 0) {
      const distanceBps = (Math.abs(currentPrice - order.targetPrice) / order.targetPrice) * 10000;
      if (distanceBps > 100) {
        // 100 bps = 1.0%
        return {
          shouldCancel: true,
          reason: `Price ran away from target entry by ${(distanceBps / 100).toFixed(2)}%`,
        };
      }
    }

    return { shouldCancel: false };
  }
}
