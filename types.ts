export enum CoinSymbol {
  BTC = 'BTCUSDT',
  ETH = 'ETHUSDT',
  SOL = 'SOLUSDT',
}

export enum PositionType {
  LONG = 'LONG',
  SHORT = 'SHORT',
  NONE = 'NONE',
}

export enum BotStatus {
  MONITORING = 'Monitoring',
  WAITING = 'Waiting for Signal',
  IN_LONG = 'In Long Trade',
  IN_SHORT = 'In Short Trade',
}

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface TradeConfig {
  initialBalance: number;
  leverage: number;
  marginPercent: number; // 0.01 for 1%
  stopLossPercent: number; // 0.85 for 85% of margin
}

export interface Position {
  symbol: CoinSymbol;
  type: PositionType;
  entryPrice: number;
  size: number; // Notional size in USDT
  quantity: number; // Amount of coin
  initialMargin: number;
  timestamp: number;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  symbol: string;
  action: string;
  details: string;
  type: 'info' | 'success' | 'error' | 'warning';
}

export interface MarketState {
  symbol: CoinSymbol;
  price: number;
  candles: Candle[];
  fastMA: number | null; // EMA 9
  slowMA: number | null; // SMA 21
  lastAction: 'BUY' | 'SELL' | null;
}

export interface BotState {
  isRunning: boolean;
  equity: number;
  balance: number; // Realized balance
  positions: Record<string, Position | null>;
  marketData: Record<string, MarketState>;
}