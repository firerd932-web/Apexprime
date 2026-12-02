/**
 * APEX PRIME — Paper Execution Adapter & Local Demo Wallet Store
 * Strict Paper-Only execution. ZERO connection to real exchange order APIs.
 * Enforces manual-close-only policy for filled positions.
 */

import {
  PaperOrder,
  PaperPosition,
  DemoWallet,
  DeltaProduct,
  StructuralPlan,
  OrderBookMetrics,
} from "../analysis/types.ts";
import {
  calculateNotional,
  calculateSimulatedFee,
  calculatePositionPnl,
  roundToTickSize,
} from "../analysis/math.ts";
import { AuditLogger } from "../analysis/AuditLogger.ts";

export class PaperExecutionAdapter {
  private static wallet: DemoWallet = {
    initialBalance: 1000,
    cashBalance: 1000,
    reservedMargin: 0,
    availableMargin: 1000,
    unrealizedPnl: 0,
    realizedPnl: 0,
    totalFees: 0,
    equity: 1000,
    currency: "USDT",
  };

  private static orders: PaperOrder[] = [];
  private static positions: PaperPosition[] = [];
  private static closedTrades: PaperOrder[] = [];
  private static filledOrderIds = new Set<string>();

  public static getWallet(): DemoWallet {
    this.recalculateWallet();
    return { ...this.wallet };
  }

  public static resetWallet(newInitialBalance: number = 1000): { success: boolean; error?: string } {
    // Only allow reset if no active open position exists
    if (this.positions.length > 0) {
      return { success: false, error: "Cannot reset wallet while a paper position is open. Manually close it first." };
    }

    this.wallet = {
      initialBalance: newInitialBalance,
      cashBalance: newInitialBalance,
      reservedMargin: 0,
      availableMargin: newInitialBalance,
      unrealizedPnl: 0,
      realizedPnl: 0,
      totalFees: 0,
      equity: newInitialBalance,
      currency: "USDT",
    };

    this.orders = [];
    this.closedTrades = [];
    this.filledOrderIds.clear();

    AuditLogger.log("ORDER", "WALLET", `Paper demo wallet reset to $${newInitialBalance}`);
    return { success: true };
  }

  public static getOpenPositions(): PaperPosition[] {
    return [...this.positions];
  }

  public static getPendingOrders(): PaperOrder[] {
    return this.orders.filter((o) => o.status === "PENDING" || o.status === "CREATED");
  }

  public static getTradeHistory(): PaperOrder[] {
    return [...this.closedTrades];
  }

  /**
   * Automatically creates a simulated paper order when APEX engine decision triggers BUY or SELL
   */
  public static createOrder(
    product: DeltaProduct,
    direction: "BUY" | "SELL",
    requestedQty: number,
    orderType: "MARKET" | "LIMIT",
    currentPrice: number,
    plan?: StructuralPlan,
    obMetrics?: OrderBookMetrics,
    leverage: number = 10
  ): { success: boolean; order?: PaperOrder; reason?: string } {
    // Invariant check: enforce paper execution only
    if (!product.isPaperSupported) {
      return { success: false, reason: product.unsupportedReason || "Product not supported for paper trading" };
    }

    // Check exact lot quantity
    if (requestedQty < product.minimum_order_size) {
      return {
        success: false,
        reason: `Requested quantity (${requestedQty}) below product minimum order size (${product.minimum_order_size})`,
      };
    }
    if (product.position_size_limit && requestedQty > product.position_size_limit) {
      return {
        success: false,
        reason: `Requested quantity (${requestedQty}) exceeds product position size limit (${product.position_size_limit})`,
      };
    }

    // Single active position rule
    if (this.positions.length > 0) {
      return { success: false, reason: "An active paper position is already open" };
    }

    // Check margin requirement
    const notional = calculateNotional(product, requestedQty, currentPrice);
    const requiredMargin = notional / Math.max(1, leverage);
    if (requiredMargin > this.wallet.availableMargin) {
      return {
        success: false,
        reason: `Insufficient available margin ($${this.wallet.availableMargin.toFixed(2)} available, $${requiredMargin.toFixed(2)} required)`,
      };
    }

    const orderId = `paper_ord_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const now = Date.now();

    const order: PaperOrder = {
      id: orderId,
      symbol: product.symbol,
      productId: product.id,
      contractType: product.contract_type,
      settlementAsset: product.settling_asset?.symbol || "USDT",
      direction,
      orderType,
      requestedQty,
      filledQty: 0,
      targetPrice: plan ? plan.entryPrice : currentPrice,
      status: "CREATED",
      createdAt: now,
      slippage: 0,
      fee: 0,
      simulatedModel: "DELTA_PUBLIC_SIMULATED",
      entryPlan: plan,
    };

    this.orders.push(order);

    if (orderType === "MARKET") {
      return this.fillMarketOrder(order, product, currentPrice, obMetrics, leverage);
    } else {
      order.status = "PENDING";
      AuditLogger.log(
        "ORDER",
        product.symbol,
        `Pending LIMIT paper order placed: ${direction} ${requestedQty} contracts @ $${order.targetPrice}`,
        { orderId }
      );
      return { success: true, order };
    }
  }

  /**
   * Fills a MARKET order with realistic bid/ask execution and slippage
   */
  private static fillMarketOrder(
    order: PaperOrder,
    product: DeltaProduct,
    currentPrice: number,
    obMetrics?: OrderBookMetrics,
    leverage: number = 10
  ): { success: boolean; order?: PaperOrder; reason?: string } {
    if (this.filledOrderIds.has(order.id)) {
      return { success: true, order }; // Idempotent
    }

    // Determine execution price with realistic spread/slippage
    let execPrice = currentPrice;
    let slippage = 0;

    if (order.direction === "BUY") {
      // Taker buy fills at best ask + 1 tick slippage
      execPrice = obMetrics && obMetrics.bestAsk > 0 ? obMetrics.bestAsk : currentPrice;
      const tick = parseFloat(product.tick_size || "0.1") || 0.1;
      slippage = tick;
      execPrice += slippage;
    } else {
      // Taker sell fills at best bid - 1 tick slippage
      execPrice = obMetrics && obMetrics.bestBid > 0 ? obMetrics.bestBid : currentPrice;
      const tick = parseFloat(product.tick_size || "0.1") || 0.1;
      slippage = tick;
      execPrice = Math.max(0.0001, execPrice - slippage);
    }

    execPrice = roundToTickSize(execPrice, product.tick_size);

    const fee = calculateSimulatedFee(product, order.requestedQty, execPrice, true);
    const notional = calculateNotional(product, order.requestedQty, execPrice);
    const margin = notional / Math.max(1, leverage);

    order.filledQty = order.requestedQty;
    order.fillPrice = execPrice;
    order.slippage = slippage;
    order.fee = fee;
    order.status = "FILLED";
    order.filledAt = Date.now();

    this.filledOrderIds.add(order.id);

    // Reserve margin & deduct fee
    this.wallet.cashBalance -= fee;
    this.wallet.totalFees += fee;
    this.wallet.reservedMargin += margin;
    this.wallet.availableMargin = Math.max(0, this.wallet.cashBalance - this.wallet.reservedMargin);

    // Create Paper Position
    const positionId = `paper_pos_${Date.now()}`;
    const position: PaperPosition = {
      id: positionId,
      orderId: order.id,
      symbol: product.symbol,
      productId: product.id,
      contractType: product.contract_type,
      settlementAsset: product.settling_asset?.symbol || "USDT",
      direction: order.direction === "BUY" ? "LONG" : "SHORT",
      quantity: order.filledQty,
      entryPrice: execPrice,
      markPrice: execPrice,
      unrealizedPnl: 0,
      unrealizedPnlPercent: 0,
      realizedPnl: 0,
      feesPaid: fee,
      openedAt: Date.now(),
      entryPlan: order.entryPlan || {
        direction: order.direction === "BUY" ? "LONG" : "SHORT",
        entryPrice: execPrice,
        stopLoss: execPrice * 0.98,
        takeProfit1: execPrice * 1.02,
        takeProfit2: execPrice * 1.04,
        riskRewardRatio1: 1.5,
        riskRewardRatio2: 2.5,
        atr: execPrice * 0.01,
        riskAmountPerContract: execPrice * 0.02,
      },
      slTouched: false,
      tp1Touched: false,
      tp2Touched: false,
      oppositePressureWarning: false,
    };

    this.positions.push(position);
    this.recalculateWallet();

    AuditLogger.log(
      "ORDER",
      product.symbol,
      `Paper order FILLED: ${position.direction} ${position.quantity} contracts @ $${execPrice.toFixed(2)} (Fee: $${fee.toFixed(4)})`,
      { orderId: order.id, positionId }
    );

    return { success: true, order };
  }

  /**
   * Checks pending orders against current market price for limit fill simulation
   */
  public static checkPendingFills(
    product: DeltaProduct,
    currentPrice: number,
    obMetrics?: OrderBookMetrics,
    leverage: number = 10
  ): PaperOrder[] {
    const filled: PaperOrder[] = [];
    const pendings = this.orders.filter((o) => o.status === "PENDING" && o.symbol === product.symbol);

    for (const ord of pendings) {
      if (!ord.targetPrice) continue;
      const shouldFill =
        ord.direction === "BUY"
          ? currentPrice <= ord.targetPrice
          : currentPrice >= ord.targetPrice;

      if (shouldFill) {
        const res = this.fillMarketOrder(ord, product, ord.targetPrice, obMetrics, leverage);
        if (res.success && res.order) {
          filled.push(res.order);
        }
      }
    }

    return filled;
  }

  /**
   * Cancels a pending unfilled entry order
   */
  public static cancelPendingOrder(orderId: string, reason = "Cancelled by user"): boolean {
    const ord = this.orders.find((o) => o.id === orderId);
    if (!ord || (ord.status !== "PENDING" && ord.status !== "CREATED")) {
      return false;
    }

    ord.status = "CANCELLED";
    AuditLogger.log("ORDER", ord.symbol, `Pending order cancelled: ${reason}`, { orderId });
    return true;
  }

  /**
   * Cancels all pending orders for symbol (used on symbol switch or engine stop)
   */
  public static cancelAllPendingForSymbol(symbol: string, reason = "Engine state change"): void {
    const pendings = this.orders.filter(
      (o) => o.symbol === symbol && (o.status === "PENDING" || o.status === "CREATED")
    );
    for (const ord of pendings) {
      ord.status = "CANCELLED";
      AuditLogger.log("ORDER", ord.symbol, `Pending order cancelled: ${reason}`, { orderId: ord.id });
    }
  }

  /**
   * Updates mark price and unrealized PnL of open positions
   */
  public static updatePositionsMarkPrice(product: DeltaProduct, markPrice: number): void {
    if (markPrice <= 0) return;
    for (const pos of this.positions) {
      if (pos.symbol === product.symbol) {
        pos.markPrice = markPrice;
        const pnl = calculatePositionPnl(
          product,
          pos.direction,
          pos.quantity,
          pos.entryPrice,
          markPrice,
          0 // fees already accounted in cash balance
        );
        pos.unrealizedPnl = pnl.grossPnl;
        pos.unrealizedPnlPercent = pnl.pnlPercent;
      }
    }
    this.recalculateWallet();
  }

  /**
   * CRITICAL ACTION: MANUAL CLOSE ONLY.
   * Settles the position upon explicit user confirmation.
   */
  public static manualClosePosition(
    positionId: string,
    product: DeltaProduct,
    currentPrice: number,
    obMetrics?: OrderBookMetrics
  ): { success: boolean; trade?: PaperOrder; error?: string } {
    const posIndex = this.positions.findIndex((p) => p.id === positionId);
    if (posIndex === -1) {
      return { success: false, error: "Position not found or already closed" };
    }

    const pos = this.positions[posIndex];

    // Determine exit price with 1 tick slippage
    let exitPrice = currentPrice;
    const tick = parseFloat(product.tick_size || "0.1") || 0.1;
    if (pos.direction === "LONG") {
      exitPrice = obMetrics && obMetrics.bestBid > 0 ? obMetrics.bestBid : currentPrice;
      exitPrice = Math.max(0.0001, exitPrice - tick);
    } else {
      exitPrice = obMetrics && obMetrics.bestAsk > 0 ? obMetrics.bestAsk : currentPrice;
      exitPrice += tick;
    }
    exitPrice = roundToTickSize(exitPrice, product.tick_size);

    const closeFee = calculateSimulatedFee(product, pos.quantity, exitPrice, true);
    const pnlCalc = calculatePositionPnl(
      product,
      pos.direction,
      pos.quantity,
      pos.entryPrice,
      exitPrice,
      closeFee
    );

    // Release margin and settle cash
    const notional = calculateNotional(product, pos.quantity, pos.entryPrice);
    const leverage = 10;
    const releasedMargin = notional / leverage;

    this.wallet.reservedMargin = Math.max(0, this.wallet.reservedMargin - releasedMargin);
    this.wallet.cashBalance += pnlCalc.netPnl;
    this.wallet.realizedPnl += pnlCalc.netPnl;
    this.wallet.totalFees += closeFee;

    // Record trade history entry
    const closedTrade: PaperOrder = {
      id: `closed_${pos.id}`,
      symbol: pos.symbol,
      productId: pos.productId,
      contractType: pos.contractType,
      settlementAsset: pos.settlementAsset,
      direction: pos.direction === "LONG" ? "BUY" : "SELL",
      orderType: "MARKET",
      requestedQty: pos.quantity,
      filledQty: pos.quantity,
      fillPrice: pos.entryPrice,
      closePrice: exitPrice,
      status: "MANUAL_CLOSED",
      createdAt: pos.openedAt,
      filledAt: pos.openedAt,
      closedAt: Date.now(),
      slippage: tick,
      fee: pos.feesPaid + closeFee,
      grossPnl: pnlCalc.grossPnl,
      netPnl: pnlCalc.netPnl,
      simulatedModel: "DELTA_PUBLIC_SIMULATED",
      entryPlan: pos.entryPlan,
    };

    this.closedTrades.unshift(closedTrade);
    this.positions.splice(posIndex, 1);
    this.recalculateWallet();

    AuditLogger.log(
      "POSITION",
      pos.symbol,
      `MANUAL CLOSE EXECUTED: Closed ${pos.direction} ${pos.quantity} contracts @ $${exitPrice.toFixed(2)} | Net PnL: $${pnlCalc.netPnl >= 0 ? "+" : ""}${pnlCalc.netPnl.toFixed(2)} (${pnlCalc.pnlPercent.toFixed(2)}%)`,
      { positionId: pos.id, exitPrice, netPnl: pnlCalc.netPnl }
    );

    return { success: true, trade: closedTrade };
  }

  private static recalculateWallet(): void {
    let totalUnrealized = 0;
    for (const pos of this.positions) {
      totalUnrealized += pos.unrealizedPnl;
    }

    this.wallet.unrealizedPnl = totalUnrealized;
    this.wallet.equity = this.wallet.cashBalance + totalUnrealized;
    this.wallet.availableMargin = Math.max(0, this.wallet.equity - this.wallet.reservedMargin);
  }
}
