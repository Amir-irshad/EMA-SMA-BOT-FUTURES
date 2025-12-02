import { useState, useEffect, useCallback, useRef } from 'react';
import { BotState, CoinSymbol, PositionType, LogEntry, Candle } from '../types';
import { MONITORED_ASSETS, MA_FAST_PERIOD, MA_SLOW_PERIOD } from '../constants';
import { 
    fetchHistoricalCandles, 
    createWebSocketConnection, 
    executeTradeWith1Percent,
    manualClosePosition,
    getAccountInfo,
    closeAllPositions,
    getOpenPositions,
    fetchDailyPnL 
} from '../services/binanceService';
import { analyzeMarket } from '../strategy';

export const useBotLogic = () => {
  const [initialStartBalance, setInitialStartBalance] = useState<number>(0);
  const tradeLockRef = useRef<Record<string, number>>({}); 
  const bootTimeRef = useRef<number>(Date.now());
  const processingRef = useRef<boolean>(false);

  // LOGS: We will keep logs limited to 100 entries to prevent memory leak
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const wsRef = useRef<WebSocket | null>(null);

  const [botState, setBotState] = useState<BotState>({
    isRunning: false,
    equity: 0, 
    balance: 0,
    dailyPnL: 0, 
    positions: {
      [CoinSymbol.BTC]: null,
      [CoinSymbol.ETH]: null,
      [CoinSymbol.SOL]: null,
    },
    marketData: {
      [CoinSymbol.BTC]: { symbol: CoinSymbol.BTC, price: 0, candles: [], fastMA: null, slowMA: null, lastAction: 0, lastTradeCandleTime: 0 },
      [CoinSymbol.ETH]: { symbol: CoinSymbol.ETH, price: 0, candles: [], fastMA: null, slowMA: null, lastAction: 0, lastTradeCandleTime: 0 },
      [CoinSymbol.SOL]: { symbol: CoinSymbol.SOL, price: 0, candles: [], fastMA: null, slowMA: null, lastAction: 0, lastTradeCandleTime: 0 },
    },
  });

  const addLog = useCallback((symbol: string, action: string, details: string, type: LogEntry['type'] = 'info') => {
    const newLog: LogEntry = {
      id: Math.random().toString(36).substr(2, 9),
      timestamp: new Date().toLocaleTimeString(),
      symbol,
      action,
      details,
      type
    };
    setLogs(prev => {
        const list = [...prev, newLog];
        return list.length > 100 ? list.slice(-100) : list;
    }); 
  }, []);

  // STARTUP TIMER
  useEffect(() => {
    bootTimeRef.current = Date.now();
    addLog('SYSTEM', 'BOOT', 'Bot Starting...');
    const timer = setTimeout(() => {
        setBotState(prev => ({ ...prev, isRunning: true }));
        addLog('SYSTEM', 'READY', 'System Active. Scanning for signals...');
    }, 2500);
    return () => clearTimeout(timer);
  }, [addLog]);

  const syncWithBinance = useCallback(async () => {
      // Basic Sync logic
      const acctInfo = await getAccountInfo();
      const realPositionsData = await getOpenPositions();
      const dailyPnLValue = await fetchDailyPnL(); 
      
      setBotState(prev => {
          const updatedPositions = { ...prev.positions };
          MONITORED_ASSETS.forEach(symbol => {
              const binancePos = realPositionsData.find((p: any) => p.symbol === symbol);
              if (binancePos) {
                  updatedPositions[symbol] = {
                      symbol: symbol,
                      type: binancePos.type === 'LONG' ? PositionType.LONG : PositionType.SHORT,
                      quantity: binancePos.quantity,
                      entryPrice: binancePos.entryPrice,
                      markPrice: binancePos.markPrice,
                      unRealizedProfit: binancePos.unRealizedProfit,
                      size: binancePos.quantity * binancePos.entryPrice,
                      leverage: binancePos.leverage, 
                      timestamp: prev.positions[symbol]?.timestamp || Date.now()
                  };
              } else {
                  updatedPositions[symbol] = null;
              }
          });

          return {
              ...prev,
              balance: acctInfo.walletBalance,
              equity: acctInfo.equity,
              dailyPnL: dailyPnLValue,
              positions: updatedPositions
          };
      });
      setInitialStartBalance(prev => (prev === 0 && acctInfo.walletBalance > 0 ? acctInfo.walletBalance : prev));
  }, []);

  // Interval for Balance Sync (Every 5 seconds)
  useEffect(() => {
    syncWithBinance();
    const intervalId = setInterval(syncWithBinance, 5000); 
    return () => clearInterval(intervalId);
  }, [syncWithBinance]);

  // --- CORE TRADING LOGIC ---
  const processMarketData = useCallback((symbol: CoinSymbol, candle: Candle) => {
    if (processingRef.current) return;
    
    setBotState(prevState => {
      const currentPosition = prevState.positions[symbol];
      const prevMarket = prevState.marketData[symbol];
      
      // 1. DUPLICATE PROTECTION: Only append if new, else update last
      let updatedCandles = [...prevMarket.candles];
      const lastIndex = updatedCandles.length - 1;
      
      if (lastIndex >= 0 && updatedCandles[lastIndex].time === candle.time) {
          updatedCandles[lastIndex] = candle;
      } else {
          updatedCandles.push(candle);
      }
      
      if (updatedCandles.length > 999) {
          updatedCandles = updatedCandles.slice(-999);
      }

      // 2. RUN STRATEGY (This analyzes 'updatedCandles')
      const tempMarket = { ...prevMarket, candles: updatedCandles };
      // Pass existing lastTradeCandleTime to prevent internal filtering in strategy.ts if handled here
      const { signal, fastMA, slowMA } = analyzeMarket(tempMarket, candle, !!currentPosition);
      
      // 3. DEFINE "CONFIRMED" CANDLE (Strictly 2nd to last, the one that just closed)
      const len = updatedCandles.length;
      // We analyze indices: Live(len-1), Closed(len-2), Prior(len-3)
      const confirmedCandleIndex = len - 2;
      const signalTime = len > 2 ? updatedCandles[confirmedCandleIndex].time : 0;
      
      // 4. TIMING CHECKS
      // Fix: A signal candle (Open 08:00) closes at 08:15.
      // We should trade it if 08:15 >= bootTime, NOT if 08:00 >= bootTime.
      const FIFTEEN_MIN_MS = 15 * 60 * 1000;
      const signalCloseTime = signalTime + FIFTEEN_MIN_MS;
      
      const isHistorical = signalCloseTime < bootTimeRef.current;
      const isLocked = tradeLockRef.current[symbol] === signalTime;
      const isNew = signalTime !== prevMarket.lastTradeCandleTime;

      if (prevState.isRunning && signal && isNew && !isLocked && !isHistorical) {
          
          // LOCK IMMEDIATELY to prevent double firing in same render cycle
          tradeLockRef.current[symbol] = signalTime;

          const execute = async () => {
             processingRef.current = true;
             const side = signal === PositionType.LONG ? 'BUY' : 'SELL';
             
             // Check for Reversal
             if (currentPosition) {
                 if (currentPosition.type !== signal) {
                     addLog(symbol, 'SIGNAL', `Reverse: Closing ${currentPosition.type}, Open ${signal}...`, 'warning');
                     await closeAllPositions([symbol]);
                 } else {
                     // Already holding same direction
                     processingRef.current = false;
                     return;
                 }
             }

             addLog(symbol, 'EXEC', `Attempting ${side} Entry... (Cross Confirmed)`, 'info');
             await executeTradeWith1Percent(symbol, side, candle.close);
             
             // Allow time for exchange to process
             setTimeout(() => {
                 syncWithBinance();
                 processingRef.current = false;
             }, 3000);
          };
          execute();

          return {
            ...prevState,
            marketData: {
                ...prevState.marketData,
                [symbol]: { 
                    ...prevMarket, 
                    price: candle.close, 
                    candles: updatedCandles, 
                    fastMA, 
                    slowMA, 
                    lastTradeCandleTime: signalTime 
                }
            }
         };
      }
      
      // Standard UI Update (No Trade)
      return {
        ...prevState,
        marketData: {
            ...prevState.marketData, 
            [symbol]: { 
                ...prevMarket, 
                price: candle.close, 
                candles: updatedCandles, 
                fastMA, 
                slowMA 
                // Don't update lastTradeCandleTime if we didn't trade
            }
        }
      };
    });
  }, [addLog, syncWithBinance]);

  const toggleBot = () => {
    setBotState(prev => ({ ...prev, isRunning: !prev.isRunning }));
    if (!botState.isRunning) { setTimeout(syncWithBinance, 500); }
  };

  const handleManualClose = async (symbol: string) => {
    const position = botState.positions[symbol];
    if (!position) return;
    addLog(symbol, 'MANUAL', 'Closing position via UI...', 'warning');
    await manualClosePosition(symbol, position.quantity, position.type);
    setBotState(prev => ({ ...prev, positions: { ...prev.positions, [symbol]: null } }));
    setTimeout(() => syncWithBinance(), 1500);
  };

  // INITIALIZATION
  useEffect(() => {
    const initData = async () => {
        tradeLockRef.current = {}; 
        const newData: any = {};
        for (const symbol of MONITORED_ASSETS) {
            try {
                const fetchedCandles = await fetchHistoricalCandles(symbol);
                const safeCandles = Array.isArray(fetchedCandles) ? fetchedCandles : [];
                
                // IMPORTANT: We do NOT set tradeLockRef here anymore. 
                // We let 'isHistorical' (CloseTime < BootTime) handle the filtering.
                // This ensures if a signal JUST happened, we don't accidentally hard-lock it if it's still "Fresh".
                
                newData[symbol] = {
                    symbol,
                    candles: safeCandles,
                    price: safeCandles.length > 0 ? safeCandles[safeCandles.length - 1].close : 0,
                    fastMA: 0,
                    slowMA: 0,
                    lastAction: 0,
                    lastTradeCandleTime: 0 // Reset to 0 to allow new logic to scan cleanly
                };
            } catch (error) { console.error(error); }
        }
        
        setBotState(prev => ({
            ...prev,
            marketData: {
                ...prev.marketData,
                ...(newData[CoinSymbol.BTC] && { [CoinSymbol.BTC]: newData[CoinSymbol.BTC] }),
                ...(newData[CoinSymbol.ETH] && { [CoinSymbol.ETH]: newData[CoinSymbol.ETH] }),
                ...(newData[CoinSymbol.SOL] && { [CoinSymbol.SOL]: newData[CoinSymbol.SOL] }),
            }
        }));
    };
    initData();
  }, []);

  useEffect(() => {
    if (botState.isRunning && !wsRef.current) {
        wsRef.current = createWebSocketConnection(MONITORED_ASSETS, (symbol, candle) => {
            processMarketData(symbol, candle);
        });
    } else if (!botState.isRunning && wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
    }
    return () => { wsRef.current?.close(); };
  }, [botState.isRunning, processMarketData]);

  return { botState, initialStartBalance, logs, toggleBot, handleManualClose };
};