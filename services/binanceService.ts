import CryptoJS from 'crypto-js';
import { CoinSymbol, Candle } from '../types';
import { TIMEFRAME } from '../constants';

const WS_URL = 'wss://fstream.binance.com'; 
const FUTURES_PROXY_URL = '/binance-proxy'; 

const signQuery = (queryString: string, secret: string) => {
    return CryptoJS.HmacSHA256(queryString, secret).toString(CryptoJS.enc.Hex);
};

const getCredentials = () => {
    const apiKey = import.meta.env.VITE_BINANCE_API_KEY;
    const secretKey = import.meta.env.VITE_BINANCE_SECRET_KEY;
    return { apiKey, secretKey };
};

// SOL = Integer (0), BTC=3, ETH=2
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

export const setLeverage = async (symbol: CoinSymbol) => {
    const { apiKey, secretKey } = getCredentials();
    if (!apiKey || !secretKey) return;
    const leverage = getMaxLeverage(symbol);
    try {
        const query = `symbol=${symbol}&leverage=${leverage}&recvWindow=60000&timestamp=${Date.now()}`;
        const signature = signQuery(query, secretKey);
        await fetch(`${FUTURES_PROXY_URL}/fapi/v1/leverage?${query}&signature=${signature}`, {
            method: 'POST', headers: { 'X-MBX-APIKEY': apiKey }
        });
        console.log(`[INFO] Leverage set to ${leverage}x for ${symbol}`);
    } catch (e) { console.error('Leverage error', e); }
};

export const executeTradeWith1Percent = async (symbol: CoinSymbol, side: 'BUY' | 'SELL', currentPrice: number) => {
    const { apiKey, secretKey } = getCredentials();
    if (!apiKey || !secretKey) return;
    try {
        const leverage = getMaxLeverage(symbol); 
        await setLeverage(symbol);
        const acct = await getAccountInfo();
        const dynamicBalance = acct.availableBalance;
        
        if (dynamicBalance <= 1) return; 

        // STRICT 1% Calculation
        const targetMarginUsd = dynamicBalance * 0.01; 
        const notionalSizeUsd = targetMarginUsd * leverage;
        let rawQuantity = notionalSizeUsd / currentPrice;

        const precision = getStepSize(symbol);
        let quantityFormatted = rawQuantity.toFixed(precision);
        if (precision === 0) quantityFormatted = Math.floor(rawQuantity).toString();

        console.log(`[EXEC] ${side} ${symbol} | 1% Margin: $${targetMarginUsd.toFixed(2)} | Qty: ${quantityFormatted}`);

        const queryParams = [
            `symbol=${symbol}`,
            `side=${side}`,
            `type=MARKET`,
            `quantity=${quantityFormatted}`,
            `recvWindow=60000`,
            `timestamp=${Date.now()}`
        ].join('&');

        const signature = signQuery(queryParams, secretKey);
        const response = await fetch(`${FUTURES_PROXY_URL}/fapi/v1/order?${queryParams}&signature=${signature}`, {
            method: 'POST', headers: { 'X-MBX-APIKEY': apiKey }
        });

        if(!response.ok) {
             const err = await response.json();
             console.error(`ORDER FAILED [${symbol}]:`, err);
        } else {
             console.log(`ORDER SUCCESS [${symbol}]`);
        }

    } catch (e) { console.error("Exec Error:", e); }
};

export const fetchDailyPnL = async (): Promise<number> => {
    const { apiKey, secretKey } = getCredentials();
    if (!apiKey || !secretKey) return 0;
    try {
        const startTime = new Date().setHours(0,0,0,0); 
        const query = `incomeType=REALIZED_PNL&startTime=${startTime}&recvWindow=60000&timestamp=${Date.now()}`;
        const signature = signQuery(query, secretKey);
        const response = await fetch(`${FUTURES_PROXY_URL}/fapi/v1/income?${query}&signature=${signature}`, {
            method: 'GET', headers: { 'X-MBX-APIKEY': apiKey }
        });
        if (!response.ok) return 0;
        const data = await response.json();
        if (Array.isArray(data)) return data.reduce((acc: number, item: any) => acc + parseFloat(item.income), 0);
        return 0;
    } catch (error) { return 0; }
};

const closeSpecificCoin = async (symbol: string, amt: number, apiKey: string, secretKey: string) => {
    try {
        const absQty = Math.abs(amt);
        const side = amt > 0 ? 'SELL' : 'BUY';
        let closeQty = absQty.toFixed(2);
        if (symbol.includes('SOL')) closeQty = Math.floor(absQty).toFixed(0);
        if (symbol.includes('BTC')) closeQty = absQty.toFixed(3);
        const closeQuery = `symbol=${symbol}&side=${side}&type=MARKET&quantity=${closeQty}&reduceOnly=true&recvWindow=60000&timestamp=${Date.now()}`;
        const sig = signQuery(closeQuery, secretKey);
        await fetch(`${FUTURES_PROXY_URL}/fapi/v1/order?${closeQuery}&signature=${sig}`, {
            method: 'POST', headers: { 'X-MBX-APIKEY': apiKey }
        });
    } catch (e) { console.error(`Failed to close ${symbol}`, e); }
}

export const manualClosePosition = async (symbol: string, quantity: number, type: 'LONG' | 'SHORT') => {
    const { apiKey, secretKey } = getCredentials();
    if (!apiKey || !secretKey) return;
    const adjustedAmt = type === 'LONG' ? quantity : -quantity;
    await closeSpecificCoin(symbol, adjustedAmt, apiKey, secretKey);
};

export const closeAllPositions = async (symbols: CoinSymbol[]) => {
    const positions = await getOpenPositions(); 
    const { apiKey, secretKey } = getCredentials();
    if (!apiKey || !secretKey) return;
    const open = positions.filter((p: any) => parseFloat(p.positionAmt) !== 0 && symbols.includes(p.symbol as CoinSymbol));
    for (const pos of open) {
        await closeSpecificCoin(pos.symbol, parseFloat(pos.positionAmt), apiKey, secretKey);
    }
};

export const getAccountInfo = async (): Promise<{ walletBalance: number, availableBalance: number, equity: number }> => {
    const { apiKey, secretKey } = getCredentials();
    if (!apiKey || !secretKey) return { walletBalance: 0, availableBalance: 0, equity: 0 };
    try {
        const query = `recvWindow=60000&timestamp=${Date.now()}`;
        const signature = signQuery(query, secretKey);
        const response = await fetch(`${FUTURES_PROXY_URL}/fapi/v2/account?${query}&signature=${signature}`, {
            method: 'GET', headers: { 'X-MBX-APIKEY': apiKey }
        });
        if(!response.ok) return { walletBalance: 0, availableBalance: 0, equity: 0 };
        const data = await response.json();
        return {
            walletBalance: parseFloat(data.totalWalletBalance),
            availableBalance: parseFloat(data.availableBalance),
            equity: parseFloat(data.totalMarginBalance) 
        };
    } catch (error) { return { walletBalance: 0, availableBalance: 0, equity: 0 }; }
};

export const getFuturesBalance = async (): Promise<number> => {
    const info = await getAccountInfo();
    return info.availableBalance;
};

export const getOpenPositions = async (): Promise<any[]> => {
    const { apiKey, secretKey } = getCredentials();
    if (!apiKey || !secretKey) return [];
    try {
        const query = `recvWindow=60000&timestamp=${Date.now()}`;
        const signature = signQuery(query, secretKey);
        const response = await fetch(`${FUTURES_PROXY_URL}/fapi/v2/positionRisk?${query}&signature=${signature}`, {
            headers: { 'X-MBX-APIKEY': apiKey }
        });
        if (!response.ok) return [];
        const data = await response.json();
        if (!Array.isArray(data)) return [];
        
        const activePositions = data.filter((p: any) => parseFloat(p.positionAmt) !== 0);

        for (const pos of activePositions) {
            const entryPrice = parseFloat(pos.entryPrice);
            const unrealizedProfit = parseFloat(pos.unRealizedProfit);
            const amt = Math.abs(parseFloat(pos.positionAmt));
            const leverage = parseFloat(pos.leverage) || 20;
            const initialMargin = (entryPrice * amt) / leverage;
            const roePercentage = initialMargin > 0 ? (unrealizedProfit / initialMargin) * 100 : 0;
            if (roePercentage <= -50) {
                await closeSpecificCoin(pos.symbol, parseFloat(pos.positionAmt), apiKey, secretKey);
            }
        }

        return activePositions.map((p: any) => ({
            symbol: p.symbol,
            entryPrice: parseFloat(p.entryPrice),      
            quantity: Math.abs(parseFloat(p.positionAmt)),
            unRealizedProfit: parseFloat(p.unRealizedProfit),
            markPrice: parseFloat(p.markPrice),
            leverage: parseFloat(p.leverage),
            positionAmt: parseFloat(p.positionAmt),
            type: parseFloat(p.positionAmt) > 0 ? 'LONG' : 'SHORT'
        }));
    } catch (error) { return []; }
};

// (At bottom of file)
export const fetchHistoricalCandles = async (symbol: CoinSymbol, interval: string = TIMEFRAME, limit: number = 999): Promise<Candle[]> => {
  try {
    const response = await fetch(`${FUTURES_PROXY_URL}/fapi/v1/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`);
    if (!response.ok) throw new Error('Network response was not ok');
    const data = await response.json();
    return data.map((d: any) => ({
      time: d[0], open: parseFloat(d[1]), high: parseFloat(d[2]), low: parseFloat(d[3]), close: parseFloat(d[4]), volume: parseFloat(d[5]),
    }));
  } catch (error) { return []; }
};

export const createWebSocketConnection = (symbols: CoinSymbol[], onMessage: (symbol: CoinSymbol, candle: Candle) => void): WebSocket => {
  const streams = symbols.map(s => `${s.toLowerCase()}@kline_${TIMEFRAME}`).join('/');
  const ws = new WebSocket(`${WS_URL}/stream?streams=${streams}`);
  ws.onmessage = (event) => {
    const response = JSON.parse(event.data);
    const message = response.data || response;
    if (message.e === 'kline' && message.k.i === TIMEFRAME) {
      onMessage(message.s as CoinSymbol, {
        time: message.k.t, open: parseFloat(message.k.o), high: parseFloat(message.k.h), low: parseFloat(message.k.l), close: parseFloat(message.k.c), volume: parseFloat(message.k.v),
      });
    }
  };
  return ws;
};