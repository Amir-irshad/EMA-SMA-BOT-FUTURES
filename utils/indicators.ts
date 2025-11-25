import { Candle } from '../types';

export const calculateSMA = (data: Candle[], period: number): number | null => {
  if (data.length < period) return null;
  const slice = data.slice(-period);
  const sum = slice.reduce((acc, candle) => acc + candle.close, 0);
  return sum / period;
};

export const calculateEMA = (data: Candle[], period: number, prevEMA: number | null = null): number | null => {
  if (data.length === 0) return null;
  
  const currentPrice = data[data.length - 1].close;
  const k = 2 / (period + 1);

  if (prevEMA === null) {
    // If no previous EMA, use SMA as the starting point if we have enough data
    if (data.length >= period) {
       return calculateSMA(data, period);
    }
    // Fallback for very first calculation if strictly needed, though usually we wait
    return currentPrice;
  }

  return (currentPrice - prevEMA) * k + prevEMA;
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