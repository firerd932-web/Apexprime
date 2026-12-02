/**
 * APEX PRIME — Order Book Builder
 * Manages L2 order book state, sequence tracking, and depth metrics
 */

import { OrderBookLevel, OrderBookState, OrderBookMetrics } from "./types.ts";

export class OrderBookBuilder {
  private symbol = "";
  private bids = new Map<number, number>(); // price -> size
  private asks = new Map<number, number>(); // price -> size
  private lastSequence = 0;
  private lastChecksum?: number;
  private source: "WS_SNAPSHOT" | "WS_UPDATE" | "REST_SNAPSHOT" = "REST_SNAPSHOT";
  private isSequenceValid = false;
  private isChecksumValid = true;
  private updatedAt = 0;

  constructor(symbol: string = "") {
    this.symbol = symbol;
  }

  public reset(symbol: string): void {
    this.symbol = symbol;
    this.bids.clear();
    this.asks.clear();
    this.lastSequence = 0;
    this.lastChecksum = undefined;
    this.source = "REST_SNAPSHOT";
    this.isSequenceValid = false;
    this.isChecksumValid = true;
    this.updatedAt = 0;
  }

  /**
   * Applies full snapshot (from WS snapshot or REST snapshot)
   */
  public applySnapshot(
    bids: OrderBookLevel[],
    asks: OrderBookLevel[],
    sequence: number = 0,
    source: "WS_SNAPSHOT" | "REST_SNAPSHOT" = "WS_SNAPSHOT",
    checksum?: number
  ): void {
    this.bids.clear();
    this.asks.clear();

    for (const b of bids) {
      if (b.price > 0 && b.size > 0) {
        this.bids.set(b.price, b.size);
      }
    }

    for (const a of asks) {
      if (a.price > 0 && a.size > 0) {
        this.asks.set(a.price, a.size);
      }
    }

    this.lastSequence = sequence;
    this.lastChecksum = checksum;
    this.source = source;
    // REST snapshots do not prove live incremental sequence validation
    this.isSequenceValid = source === "WS_SNAPSHOT";
    this.isChecksumValid = true;
    this.updatedAt = Date.now();
  }

  /**
   * Applies incremental update from WS
   */
  public applyUpdate(
    bids: OrderBookLevel[],
    asks: OrderBookLevel[],
    sequence: number,
    checksum?: number
  ): void {
    // Check sequence continuity
    if (this.lastSequence > 0 && sequence > 0) {
      if (sequence < this.lastSequence) {
        // Out of order sequence
        this.isSequenceValid = false;
        return;
      }
      if (sequence > this.lastSequence + 1) {
        // Sequence gap detected
        this.isSequenceValid = false;
        return;
      }
    }

    for (const b of bids) {
      if (b.size <= 0) {
        this.bids.delete(b.price);
      } else if (b.price > 0) {
        this.bids.set(b.price, b.size);
      }
    }

    for (const a of asks) {
      if (a.size <= 0) {
        this.asks.delete(a.price);
      } else if (a.price > 0) {
        this.asks.set(a.price, a.size);
      }
    }

    this.lastSequence = sequence;
    this.lastChecksum = checksum;
    this.source = "WS_UPDATE";
    this.isSequenceValid = true;
    this.updatedAt = Date.now();
  }

  public getState(): OrderBookState {
    const sortedBids: OrderBookLevel[] = Array.from(this.bids.entries())
      .map(([price, size]) => ({ price, size }))
      .sort((a, b) => b.price - a.price);

    const sortedAsks: OrderBookLevel[] = Array.from(this.asks.entries())
      .map(([price, size]) => ({ price, size }))
      .sort((a, b) => a.price - b.price);

    return {
      symbol: this.symbol,
      bids: sortedBids,
      asks: sortedAsks,
      lastSequence: this.lastSequence,
      lastChecksum: this.lastChecksum,
      source: this.source,
      isSequenceValid: this.isSequenceValid,
      isChecksumValid: this.isChecksumValid,
      updatedAt: this.updatedAt,
    };
  }

  public getMetrics(): OrderBookMetrics {
    const state = this.getState();
    const sortedBids = state.bids;
    const sortedAsks = state.asks;

    const bestBid = sortedBids.length > 0 ? sortedBids[0].price : 0;
    const bestAsk = sortedAsks.length > 0 ? sortedAsks[0].price : 0;

    let spread = 0;
    let spreadBps = 0;
    if (bestBid > 0 && bestAsk > 0 && bestAsk >= bestBid) {
      spread = bestAsk - bestBid;
      const mid = (bestBid + bestAsk) / 2;
      spreadBps = mid > 0 ? (spread / mid) * 10000 : 0;
    }

    // Top 5 depths
    const top5BidLevels = sortedBids.slice(0, 5);
    const top5AskLevels = sortedAsks.slice(0, 5);
    const top5BidDepth = top5BidLevels.reduce((acc, l) => acc + l.price * l.size, 0);
    const top5AskDepth = top5AskLevels.reduce((acc, l) => acc + l.price * l.size, 0);

    // Top 10 depths
    const top10BidLevels = sortedBids.slice(0, 10);
    const top10AskLevels = sortedAsks.slice(0, 10);
    const top10BidDepth = top10BidLevels.reduce((acc, l) => acc + l.price * l.size, 0);
    const top10AskDepth = top10AskLevels.reduce((acc, l) => acc + l.price * l.size, 0);

    // Depth-weighted imbalance with exponential decay for distance from mid
    let weightedBidNotional = 0;
    let weightedAskNotional = 0;

    top10BidLevels.forEach((l, idx) => {
      const weight = Math.exp(-0.15 * idx); // Higher weight near the spread
      weightedBidNotional += l.price * l.size * weight;
    });

    top10AskLevels.forEach((l, idx) => {
      const weight = Math.exp(-0.15 * idx);
      weightedAskNotional += l.price * l.size * weight;
    });

    const totalWeighted = weightedBidNotional + weightedAskNotional;
    const depthWeightedImbalance =
      totalWeighted > 0
        ? (weightedBidNotional - weightedAskNotional) / totalWeighted
        : 0;

    return {
      bestBid,
      bestAsk,
      spread,
      spreadBps,
      top5BidDepth,
      top5AskDepth,
      top10BidDepth,
      top10AskDepth,
      depthWeightedImbalance,
    };
  }
}
