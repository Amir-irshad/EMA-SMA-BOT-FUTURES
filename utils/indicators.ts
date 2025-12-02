import { Candle } from '../types';

export const calculateSMA = (data: Candle[], period: number): number | null => {
  if (data.length < period) return null;
  const slice = data.slice(-period);
  const sum = slice.reduce((acc, candle) => acc + candle.close, 0);
  return sum / period;
};

// TRADINGVIEW-COMPATIBLE EMA (SMA Seed)
export const calculateEMA = (data: Candle[], period: number): number | null => {
  if (data.length < period) return null;

  const k = 2 / (period + 1);

  // 1. Initialize using SMA of first N candles
  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += data[i].close;
  }
  let ema = sum / period;

  // 2. Loop remaining candles to stabilize the EMA line
  for (let i = period; i < data.length; i++) {
    const currentPrice = data[i].close;
    ema = (currentPrice * k) + (ema * (1 - k));
  }

  return ema;
};

export const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
};

export const formatPct = (value: number) => {
  return `${value > 0 ? '+' : ''}${value.toFixed(2)}%`;
};