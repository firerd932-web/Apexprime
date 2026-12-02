/**
 * APEX PRIME — Standalone Paper Trading Terminal
 * Analysis & Market Data Type Definitions
 */

export type AggressorSide = "BUY" | "SELL" | "UNKNOWN";

export interface DeltaCompactTradeMessage {
  type: "trades";
  sy: string; // symbol e.g. BTCUSD
  p: string; // price
  s: number; // size in contracts
  r?: string; // "t" = aggressive buy (buyer taker), "m" = aggressive sell (maker buyer / seller taker)
  t: number; // trade timestamp (microseconds)
  ts: number; // message timestamp (microseconds)
}

export interface ClassifiedTrade {
  id: string;
  symbol: string;
  price: number;
  size: number;
  notional: number;
  side: AggressorSide;
  exchangeTimestamp: number;
  receiveTimestamp: number;
  rawRole?: string;
  isRestBootstrap?: boolean;
}

export interface WindowMetrics {
  windowSec: number;
  label: "5s" | "15s" | "1m" | "5m";
  aggBuyNotional: number;
  aggSellNotional: number;
  deltaNotional: number;
  deltaRatio: number;
  cvdChange: number;
  cvdSlope: number;
  classifiedTradeCount: number;
  unknownTradeCount: number;
}

export interface AggressorFlowState {
  symbol: string;
  sessionCvd: number;
  windows: Record<"5s" | "15s" | "1m" | "5m", WindowMetrics>;
  classifiedTradeCount: number;
  unknownTradeCount: number;
  lastTradeTimestamp: number;
  lastClassifiedSide: AggressorSide;
}

export interface OrderBookLevel {
  price: number;
  size: number;
}

export interface OrderBookState {
  symbol: string;
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  lastSequence: number;
  lastChecksum?: number;
  source: "WS_SNAPSHOT" | "WS_UPDATE" | "REST_SNAPSHOT";
  isSequenceValid: boolean;
  isChecksumValid: boolean;
  updatedAt: number;
}

export interface OrderBookMetrics {
  bestBid: number;
  bestAsk: number;
  spread: number;
  spreadBps: number;
  top5BidDepth: number;
  top5AskDepth: number;
  top10BidDepth: number;
  top10AskDepth: number;
  depthWeightedImbalance: number; // -1 to +1
}

export interface PriceReaction {
  confirmation: "BULLISH" | "BEARISH" | "NEUTRAL";
  absorptionState: "NONE" | "BUY_ABSORPTION" | "SELL_ABSORPTION";
  priceChange1m: number;
  priceChange1mBps: number;
  notes: string;
}

export interface PressureScores {
  buyPressureScore: number; // 0 to 100 (estimated model score)
  sellPressureScore: number; // 0 to 100 (estimated model score)
  dataQualityScore: number; // 0 to 100
  components: {
    aggressiveDeltaScore: number;
    cvdSlopeScore: number;
    orderBookImbalanceScore: number;
    priceConfirmationScore: number;
    contextScore: number;
  };
}

export type DecisionOutcome = "BUY" | "SELL" | "WAIT" | "BLOCKED";

export interface StructuralPlan {
  direction: "LONG" | "SHORT";
  entryPrice: number;
  stopLoss: number;
  takeProfit1: number;
  takeProfit2: number;
  riskRewardRatio1: number;
  riskRewardRatio2: number;
  atr: number;
  riskAmountPerContract: number;
}

export interface EntryDecision {
  decision: DecisionOutcome;
  reasons: string[];
  failedGates: string[];
  threshold: number;
  scores: PressureScores;
  timestamp: number;
  symbol: string;
  configuredLotSize: number;
  suggestedPlan?: StructuralPlan;
}

export type FeedState =
  | "IDLE"
  | "CONNECTING"
  | "LIVE_WS"
  | "REST_ONLY"
  | "STALE"
  | "DATA_UNSAFE"
  | "DISCONNECTED";

export interface ChannelHealth {
  subscribed: boolean;
  lastAckAt?: number;
  lastEventAt?: number;
  eventCount: number;
  ageMs?: number;
  error?: string;
}

export interface FeedHealthReport {
  overall: FeedState;
  wsConnected: boolean;
  wsAckReceived: boolean;
  channels: {
    trades: ChannelHealth;
    ob_updates: ChannelHealth;
    ticker: ChannelHealth;
    candlestick: ChannelHealth;
    mark_price: ChannelHealth;
    funding_rate?: ChannelHealth;
    system_status?: ChannelHealth;
    product_updates?: ChannelHealth;
  };
  lastCloseCode?: number;
  lastCloseReason?: string;
  reconnectAttempts: number;
  lastHeartbeatAt?: number;
}

export interface DeltaProduct {
  id: number;
  symbol: string;
  underlying_asset: { symbol: string; name?: string };
  quoting_asset: { symbol: string };
  settling_asset: { symbol: string };
  contract_type: string;
  contract_value: string;
  contract_unit_currency?: string;
  tick_size: string;
  minimum_order_size: number;
  position_size_limit?: number;
  maker_commission_rate: string;
  taker_commission_rate: string;
  state: string; // "live", "expired", etc.
  trading_status: string; // "operational", etc.
  notional_type?: string;
  is_quanto?: boolean;
  expiry_date?: string;
  strike_price?: string;
  option_type?: string;
  isPaperSupported: boolean;
  unsupportedReason?: string;
}

export interface OHLCVBar {
  time: number; // in seconds (Unix timestamp)
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface MarketTicker {
  symbol: string;
  markPrice: number;
  lastPrice: number;
  bidPrice: number;
  askPrice: number;
  high24h: number;
  low24h: number;
  volume24h: number;
  priceChange24h: number;
  priceChangePercent24h: number;
  openInterest?: number;
  fundingRate?: number;
  nextFundingTimestamp?: number;
  updatedAt: number;
}

export type PaperOrderStatus =
  | "CREATED"
  | "PENDING"
  | "PARTIALLY_FILLED"
  | "FILLED"
  | "CANCELLED"
  | "REJECTED"
  | "MANUAL_CLOSED";

export interface PaperOrder {
  id: string;
  symbol: string;
  productId: number;
  contractType: string;
  settlementAsset: string;
  direction: "BUY" | "SELL";
  orderType: "MARKET" | "LIMIT";
  requestedQty: number;
  filledQty: number;
  targetPrice?: number;
  fillPrice?: number;
  status: PaperOrderStatus;
  createdAt: number;
  filledAt?: number;
  closedAt?: number;
  slippage: number;
  fee: number;
  simulatedModel: string;
  entryPlan?: StructuralPlan;
  closePrice?: number;
  grossPnl?: number;
  netPnl?: number;
}

export interface PaperPosition {
  id: string;
  orderId: string;
  symbol: string;
  productId: number;
  contractType: string;
  settlementAsset: string;
  direction: "LONG" | "SHORT";
  quantity: number;
  entryPrice: number;
  markPrice: number;
  unrealizedPnl: number;
  unrealizedPnlPercent: number;
  realizedPnl: number;
  feesPaid: number;
  openedAt: number;
  entryPlan: StructuralPlan;
  // Warning triggers (monitor only - NEVER auto close)
  slTouched: boolean;
  tp1Touched: boolean;
  tp2Touched: boolean;
  oppositePressureWarning: boolean;
}

export interface DemoWallet {
  initialBalance: number;
  cashBalance: number;
  reservedMargin: number;
  availableMargin: number;
  unrealizedPnl: number;
  realizedPnl: number;
  totalFees: number;
  equity: number;
  currency: string;
}

export interface NewsItem {
  id: string;
  headline: string;
  publisher: string;
  category: string;
  publishedTime: string;
  affectedAssets: string[];
  link: string;
  dataTrust: string;
  impactScore: "NEUTRAL" | "CAUTION" | "BLOCKED";
}

export interface NewsGateStatus {
  state: "NEUTRAL" | "CAUTION" | "BLOCKED" | "UNAVAILABLE";
  reason: string;
  activeItems: NewsItem[];
  lastChecked: number;
}

export interface EngineConfig {
  symbol: string;
  timeframe: string; // e.g. "1m", "5m", "15m"
  manualLotSize: number;
  orderType: "MARKET" | "LIMIT";
  longEnabled: boolean;
  shortEnabled: boolean;
  chaosModeEnabled: boolean;
  chaosThresholdBonus: number;
  minDataQualityScore: number;
  maxSpreadBps: number;
  minRestingDepthUSD: number;
  demoStartingBalance: number;
  demoLeverage: number;
  dailyLossLimitUSD: number;
  maxDailyTrades: number;
}

export interface AuditLogEntry {
  id: string;
  timestamp: number;
  type: "DECISION" | "FEED" | "ORDER" | "POSITION" | "RISK" | "NEWS";
  symbol: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface AnalysisCoordinatorState {
  engineState: "IDLE" | "CONNECTING" | "RUNNING" | "STOPPED";
  symbol: string;
  timeframe: string;
  product: DeltaProduct | null;
  config: EngineConfig;
  feedHealth: FeedHealthReport;
  ticker: MarketTicker | null;
  latestPrice: number;
  candles: OHLCVBar[];
  flowState: AggressorFlowState;
  orderBookMetrics: OrderBookMetrics;
  orderBookState: {
    bids: { price: number; size: number }[];
    asks: { price: number; size: number }[];
    source: string;
    isSequenceValid: boolean;
  };
  priceReaction: PriceReaction;
  pressureScores: PressureScores;
  entryDecision: EntryDecision;
  newsGate: NewsGateStatus;
  openPositions: PaperPosition[];
  pendingOrders: PaperOrder[];
  wallet: DemoWallet;
  recentAlerts: any[];
  lastUpdateTimestamp: number;
}
