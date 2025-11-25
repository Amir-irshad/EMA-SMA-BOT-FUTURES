import CryptoJS from 'crypto-js';
import { CoinSymbol, Candle } from '../types';
import { TIMEFRAME } from '../constants'; // Importing your 15m setting

// --- CONFIGURATION ---
const WS_URL = 'wss://stream.binance.com:9443/ws'; // Spot WS (Price data is similar enough for calc)
// OR Use Futures WS if preferred: 'wss://fstream.binance.com/ws'

// This PROXY URL allows the browser to connect to Binance Futures Testnet
const FUTURES_PROXY_URL = '/binance-proxy'; 

// --- HELPERS ---
const signQuery = (queryString: string, secret: string) => {
    return CryptoJS.HmacSHA256(queryString, secret).toString(CryptoJS.enc.Hex);
};

const getStepSize = (symbol: string): number => {
    if (symbol.includes('BTC')) return 3; 
    if (symbol.includes('ETH')) return 2; 
    if (symbol.includes('SOL')) return 0; 
    return 2;
};

const getMaxLeverage = (symbol: string): number => {
    if (symbol.includes('BTC')) return 100;
    if (symbol.includes('ETH')) return 100;
    if (symbol.includes('SOL')) return 50;
    return 20;
};

const getCredentials = () => {
    const apiKey = import.meta.env.VITE_BINANCE_API_KEY;
    const secretKey = import.meta.env.VITE_BINANCE_SECRET_KEY;
    return { apiKey, secretKey };
};

// --- CORE FUNCTIONS ---

// 1. Fetch History via Proxy (Fixes CORS & 'Calculating...' freeze)
export const fetchHistoricalCandles = async (symbol: CoinSymbol, interval: string = TIMEFRAME, limit: number = 99): Promise<Candle[]> => {
  try {
    // We access the Futures Testnet Klines via the Proxy
    const response = await fetch(`${FUTURES_PROXY_URL}/fapi/v1/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`);
    
    if (!response.ok) throw new Error('Network response was not ok');
    
    const data = await response.json();
    return data.map((d: any) => ({
      time: d[0], 
      open: parseFloat(d[1]), 
      high: parseFloat(d[2]), 
      low: parseFloat(d[3]), 
      close: parseFloat(d[4]), 
      volume: parseFloat(d[5]),
    }));
  } catch (error) { 
      console.error(`Historical Data Error for ${symbol}:`, error);
      return []; 
  }
};

// 2. WebSocket Connection (Listen to specific Timeframe)
export const createWebSocketConnection = (symbols: CoinSymbol[], onMessage: (symbol: CoinSymbol, candle: Candle) => void): WebSocket => {
  // Dynamically subscribe to the correct timeframe (e.g. kline_15m)
  const streams = symbols.map(s => `${s.toLowerCase()}@kline_${TIMEFRAME}`).join('/');
  
  const ws = new WebSocket(`${WS_URL}/${streams}`);
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    
    // Only accept candles that match our Global TIMEFRAME (15m)
    if (message.e === 'kline' && message.k.i === TIMEFRAME) {
      onMessage(message.s as CoinSymbol, {
        time: message.k.t, 
        open: parseFloat(message.k.o), 
        high: parseFloat(message.k.h), 
        low: parseFloat(message.k.l), 
        close: parseFloat(message.k.c), 
        volume: parseFloat(message.k.v),
      });
    }
  };
  return ws;
};

// 3. Trade Execution
export const setLeverage = async (symbol: CoinSymbol) => {
    const { apiKey, secretKey } = getCredentials();
    if (!apiKey || !secretKey) return;
    const leverage = getMaxLeverage(symbol);
    try {
        const query = `symbol=${symbol}&leverage=${leverage}&timestamp=${Date.now()}`;
        const signature = signQuery(query, secretKey);
        await fetch(`${FUTURES_PROXY_URL}/fapi/v1/leverage?${query}&signature=${signature}`, {
            method: 'POST', headers: { 'X-MBX-APIKEY': apiKey }
        });
    } catch (e) {
        console.error('Leverage error', e);
    }
};

export const getFuturesBalance = async (): Promise<number> => {
    const { apiKey, secretKey } = getCredentials();
    if (!apiKey || !secretKey) return 10000;
    try {
        const query = `timestamp=${Date.now()}`;
        const signature = signQuery(query, secretKey);
        const response = await fetch(`${FUTURES_PROXY_URL}/fapi/v2/balance?${query}&signature=${signature}`, {
            method: 'GET', headers: { 'X-MBX-APIKEY': apiKey }
        });
        if(!response.ok) return 0;
        const data = await response.json();
        // Adjust depending on if using Testnet (often named USDT)
        const usdt = Array.isArray(data) ? data.find((a: any) => a.asset === 'USDT') : null;
        return usdt ? parseFloat(usdt.balance) : 0;
    } catch (error) { return 0; }
};

export const executeTradeWith1Percent = async (symbol: CoinSymbol, side: 'BUY' | 'SELL', currentPrice: number) => {
    const { apiKey, secretKey } = getCredentials();
    if (!apiKey || !secretKey) return;

    try {
        await setLeverage(symbol);
        const balance = await getFuturesBalance();
        
        // Safety check for empty wallet
        if (balance <= 0) {
            console.log("Balance too low");
            return;
        }

        // Logic: 5% of balance per trade, min $125
        let intendedUsdSize = balance * 0.05; 
        if (intendedUsdSize < 125) intendedUsdSize = 125; 

        let quantity = intendedUsdSize / currentPrice;
        const precision = getStepSize(symbol);
        if (precision === 0) quantity = Math.ceil(quantity); 
        const quantityFormatted = quantity.toFixed(precision);

        console.log(`🚀 Sending ${side} on ${symbol} | Qty: ${quantityFormatted}`);

        const queryParams = [`symbol=${symbol}`,`side=${side}`,`type=MARKET`,`quantity=${quantityFormatted}`,`timestamp=${Date.now()}`].join('&');
        const signature = signQuery(queryParams, secretKey);
        
        const res = await fetch(`${FUTURES_PROXY_URL}/fapi/v1/order?${queryParams}&signature=${signature}`, {
            method: 'POST', headers: { 'X-MBX-APIKEY': apiKey }
        });
        return await res.json();
    } catch (e) { console.error("Exec Error:", e); }
};

// 4. Close Positions
export const closeAllPositions = async (symbols: CoinSymbol[]) => {
    const { apiKey, secretKey } = getCredentials();
    if (!apiKey || !secretKey) return;
    try {
        const query = `timestamp=${Date.now()}`;
        const signature = signQuery(query, secretKey);
        const res = await fetch(`${FUTURES_PROXY_URL}/fapi/v2/positionRisk?${query}&signature=${signature}`, {
            headers: { 'X-MBX-APIKEY': apiKey }
        });
        const positions = await res.json();
        if (!Array.isArray(positions)) return;

        const open = positions.filter((p: any) => parseFloat(p.positionAmt) !== 0 && symbols.includes(p.symbol));
        for (const pos of open) {
            const absQty = Math.abs(parseFloat(pos.positionAmt));
            const side = parseFloat(pos.positionAmt) > 0 ? 'SELL' : 'BUY';
            let closeQty = absQty.toFixed(2);
            
            // Symbol specific precision
            if (pos.symbol.includes('SOL')) closeQty = Math.floor(absQty).toFixed(0);
            if (pos.symbol.includes('BTC')) closeQty = absQty.toFixed(3);
            
            const closeQuery = `symbol=${pos.symbol}&side=${side}&type=MARKET&quantity=${closeQty}&reduceOnly=true&timestamp=${Date.now()}`;
            const sig = signQuery(closeQuery, secretKey);
            await fetch(`${FUTURES_PROXY_URL}/fapi/v1/order?${closeQuery}&signature=${sig}`, {
                method: 'POST', headers: { 'X-MBX-APIKEY': apiKey }
            });
        }
    } catch (error) {}
};

export const getOpenPositions = async (): Promise<any[]> => {
    const { apiKey, secretKey } = getCredentials();
    if (!apiKey || !secretKey) return [];
    try {
        const timestamp = Date.now();
        const query = `timestamp=${timestamp}`;
        const signature = signQuery(query, secretKey);

        const response = await fetch(`${FUTURES_PROXY_URL}/fapi/v2/positionRisk?${query}&signature=${signature}`, {
            headers: { 'X-MBX-APIKEY': apiKey }
        });
        if (!response.ok) return [];
        const data = await response.json();
        
        // Return active positions only
        return Array.isArray(data) 
            ? data.filter((p: any) => parseFloat(p.positionAmt) !== 0) 
            : [];
    } catch (error) {
        return [];
    }
};