// file: constants.ts
import { CoinSymbol, TradeConfig } from './types';

export const MONITORED_ASSETS = [CoinSymbol.BTC, CoinSymbol.ETH, CoinSymbol.SOL];

export const DEFAULT_CONFIG: TradeConfig = {
  initialBalance: 10000.00,
  leverage: 100,
  marginPercent: 0.01,
  stopLossPercent: 0.85,
};

// Pine Script Settings
export const MA_FAST_PERIOD = 9; 
export const MA_SLOW_PERIOD = 21;

// --- IMPORTANT: CHANGE THIS TO 15m ---
export const TIMEFRAME = '15m';