export enum CoinSymbol {
  BTC = 'BTCUSDT',
  ETH = 'ETHUSDT',
  SOL = 'SOLUSDT',
}

export enum PositionType {
  LONG = 'LONG',
  SHORT = 'SHORT',
}

// Ensure TradeConfig is here
export interface TradeConfig {
  initialBalance: number;
  leverage: number;
  marginPercent: number;
  stopLossPercent: number;
}

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

// THIS IS THE INTERFACE THAT WAS MISSING
export interface MarketData {
  symbol: CoinSymbol;
  price: number;
  candles: Candle[];
  fastMA: number | null;
  slowMA: number | null;
  lastAction: number;
  lastTradeCandleTime?: number; 
}

export interface Position {
  symbol: string;
  type: PositionType;
  quantity: number;
  entryPrice: number;
  markPrice: number;     
  unRealizedProfit: number;
  size: number;          
  leverage: number;      
  timestamp: number;
}

export interface BotState {
  isRunning: boolean;
  equity: number;
  balance: number;
  dailyPnL: number;
  positions: Record<string, Position | null>;
  marketData: Record<string, MarketData>;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  symbol: string;
  action: string;
  details: string;
  type: 'info' | 'success' | 'warning' | 'error';
}