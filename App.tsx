import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  BotState, CoinSymbol, PositionType, LogEntry, MarketState, Candle
} from './types';
import { MONITORED_ASSETS, MA_FAST_PERIOD, MA_SLOW_PERIOD } from './constants';
import { calculateEMA, calculateSMA } from './utils/indicators';
import { 
    fetchHistoricalCandles, 
    createWebSocketConnection, 
    executeTradeWith1Percent,
    getFuturesBalance,
    closeAllPositions,
    getOpenPositions 
} from './services/binanceService'; // Ensure this path matches your file name (binanceServices.ts vs binanceService.ts)
import { ControlPanel } from './components/ControlPanel';
import { Dashboard } from './components/Dashboard';
import { AssetTable } from './components/AssetTable';
import { LogConsole } from './components/LogConsole';

const App: React.FC = () => {
  const [botState, setBotState] = useState<BotState>({
    isRunning: false,
    equity: 0, 
    balance: 0,
    positions: {
      [CoinSymbol.BTC]: null,
      [CoinSymbol.ETH]: null,
      [CoinSymbol.SOL]: null,
    },
    marketData: {
      [CoinSymbol.BTC]: { symbol: CoinSymbol.BTC, price: 0, candles: [], fastMA: null, slowMA: null, lastAction: null },
      [CoinSymbol.ETH]: { symbol: CoinSymbol.ETH, price: 0, candles: [], fastMA: null, slowMA: null, lastAction: null },
      [CoinSymbol.SOL]: { symbol: CoinSymbol.SOL, price: 0, candles: [], fastMA: null, slowMA: null, lastAction: null },
    },
  });

  const [logs, setLogs] = useState<LogEntry[]>([]);
  const wsRef = useRef<WebSocket | null>(null);

  const addLog = useCallback((symbol: string, action: string, details: string, type: LogEntry['type'] = 'info') => {
    const newLog: LogEntry = {
      id: Math.random().toString(36).substr(2, 9),
      timestamp: new Date().toLocaleTimeString(),
      symbol,
      action,
      details,
      type
    };
    setLogs(prev => [...prev.slice(-99), newLog]); 
  }, []);

  // --- SYNC FUNCTION: FORCES REAL DATA ONTO DASHBOARD ---
  const syncWithBinance = useCallback(async () => {
      // 1. Get Wallet
      const realBalance = await getFuturesBalance();
      
      // 2. Get Real Positions
      const realPositionsData = await getOpenPositions();
      
      setBotState(prev => {
          const updatedPositions = { ...prev.positions };
          
          // Loop through active binance trades
          MONITORED_ASSETS.forEach(symbol => {
              // Find the specific trade for this symbol in Binance data
              const binancePos = realPositionsData.find((p: any) => p.symbol === symbol);

              if (binancePos) {
                  // TRADE EXISTS ON BINANCE -> Force Local Update
                  const size = parseFloat(binancePos.positionAmt);
                  const entryPrice = parseFloat(binancePos.entryPrice);
                  
                  // Construct correct Position Object
                  updatedPositions[symbol] = {
                      symbol: symbol,
                      type: size > 0 ? PositionType.LONG : PositionType.SHORT,
                      quantity: Math.abs(size),
                      entryPrice: entryPrice,
                      size: Math.abs(size) * entryPrice,
                      initialMargin: (Math.abs(size) * entryPrice) / 20, 
                      timestamp: prev.positions[symbol]?.timestamp || Date.now()
                  };
              } else {
                  // If trade is not in Binance, verify if we need to clear local
                  // Logic to keep local consistent if pending closing...
              }
          });

          return {
              ...prev,
              balance: realBalance > 0 ? realBalance : prev.balance,
              positions: updatedPositions
          };
      });
  }, []);

  // Setup Interval to Sync Every 5 Seconds
  useEffect(() => {
    let intervalId: any;
    if (botState.isRunning) {
        intervalId = setInterval(() => {
            syncWithBinance();
        }, 5000); 
    }
    return () => clearInterval(intervalId);
  }, [botState.isRunning, syncWithBinance]);

  // --- CORE LOGIC: THE PINE SCRIPT TRANSLATION ---
  const processMarketData = useCallback((symbol: CoinSymbol, candle: Candle) => {
    setBotState(prevState => {
      const prevMarket = prevState.marketData[symbol];
      let newCandles = [...prevMarket.candles];

      // 1. Safe Array Update Logic (Avoid Duplicating Same Timestamp)
      const lastCandleIndex = newCandles.length - 1;
      
      // If we have data and the incoming candle has the same Time as our last candle
      if (newCandles.length > 0 && candle.time === newCandles[lastCandleIndex].time) {
        // Update the 'current' incomplete candle
        newCandles[lastCandleIndex] = candle; 
      } else {
        // Time has moved forward, push a new candle
        newCandles.push(candle);
        // Keep array size manageable
        newCandles = newCandles.slice(-75); 
      }

      // 2. Calculate Indicators on Current Data
      const newFastMA = calculateEMA(newCandles, MA_FAST_PERIOD, prevMarket.fastMA);
      const newSlowMA = calculateSMA(newCandles, MA_SLOW_PERIOD);

      // 3. Get Previous Completed Candle Data for 'Cross' Confirmation
      // In PineScript, reference [1] means the closed previous candle.
      const prevCandlesList = newCandles.slice(0, -1);
      // Recalculate indicators for the "finished" state of previous candle
      const prevFastMA = calculateEMA(prevCandlesList, MA_FAST_PERIOD); 
      const prevSlowMA = calculateSMA(prevCandlesList, MA_SLOW_PERIOD);

      const currentPrice = candle.close;
      
      let signalType: PositionType | null = null;
      let executeSignal = false;

      // 4. Strict Signal Logic
      if (prevState.isRunning && newFastMA && newSlowMA && prevFastMA && prevSlowMA) {
        
        // TradingView: ta.crossover(fast, slow)
        // Means: Previously Fast was BELOW Slow, NOW Fast is ABOVE Slow
        const bullishCross = (prevFastMA <= prevSlowMA) && (newFastMA > newSlowMA);

        // TradingView: ta.crossunder(fast, slow)
        // Means: Previously Fast was ABOVE Slow, NOW Fast is BELOW Slow
        const bearishCross = (prevFastMA >= prevSlowMA) && (newFastMA < newSlowMA);

        if (bullishCross) {
            signalType = PositionType.LONG;
            executeSignal = true;
        } else if (bearishCross) {
            signalType = PositionType.SHORT;
            executeSignal = true;
        }
      }

      // 5. Execution Wrapper
      if (executeSignal && signalType) {
        const currentPosition = prevState.positions[symbol];
        
        // Prevent spamming the same position
        if (!currentPosition || currentPosition.type !== signalType) {
             const runTradeSequence = async () => {
               const side = signalType === PositionType.LONG ? 'BUY' : 'SELL';
               
               // If reversing, log the close
               if (currentPosition) {
                   addLog(symbol, 'SIGNAL', `Reverse Signal: ${side}`, 'warning');
                   await closeAllPositions([symbol]); 
               }
               
               addLog(symbol, 'SIGNAL', `Exec ${side} (Trend Validated)`, 'info');
               await executeTradeWith1Percent(symbol, side, currentPrice);
               
               // Sync Balance
               setTimeout(syncWithBinance, 2500);
             };
             runTradeSequence();
        }
      }

      return {
        ...prevState,
        marketData: {
            ...prevState.marketData, 
            [symbol]: {
                ...prevMarket,
                price: currentPrice,
                candles: newCandles,
                fastMA: newFastMA,
                slowMA: newSlowMA,
            }
        }
      };
    });
  }, [addLog, syncWithBinance]);

  const toggleBot = () => {
    setBotState(prev => ({ ...prev, isRunning: !prev.isRunning }));
    if (!botState.isRunning) {
        setTimeout(syncWithBinance, 500);
    }
  };

  // --- INITIAL DATA LOAD (FIXED ERROR HERE) ---
  useEffect(() => {
    const initData = async () => {
        const realBalance = await getFuturesBalance();
        const newData: any = {};
        
        for (const symbol of MONITORED_ASSETS) {
            try {
                // Fetch data
                const fetchedCandles = await fetchHistoricalCandles(symbol);
                
                // ERROR FIX: Check if array exists before reading .length
                const safeCandles = Array.isArray(fetchedCandles) ? fetchedCandles : [];
                
                // Fallback for indicators
                const currentPrice = safeCandles.length > 0 
                    ? safeCandles[safeCandles.length - 1].close 
                    : 0;

                newData[symbol] = {
                    symbol,
                    candles: safeCandles,
                    price: currentPrice,
                    fastMA: calculateEMA(safeCandles, MA_FAST_PERIOD),
                    slowMA: calculateSMA(safeCandles, MA_SLOW_PERIOD),
                    lastAction: null
                };
            } catch (error) {
                console.error(`Init Error for ${symbol}`, error);
                // Fallback empty object so app doesn't crash
                newData[symbol] = {
                    symbol,
                    candles: [],
                    price: 0,
                    fastMA: null, slowMA: null, lastAction: null
                };
            }
        }
        
        setBotState(prev => ({
            ...prev,
            balance: realBalance > 0 ? realBalance : 10000, 
            marketData: {
                ...prev.marketData,
                [CoinSymbol.BTC]: { ...prev.marketData[CoinSymbol.BTC], ...newData[CoinSymbol.BTC] },
                [CoinSymbol.ETH]: { ...prev.marketData[CoinSymbol.ETH], ...newData[CoinSymbol.ETH] },
                [CoinSymbol.SOL]: { ...prev.marketData[CoinSymbol.SOL], ...newData[CoinSymbol.SOL] },
            }
        }));
    };
    initData();
  }, []);

  // WebSocket Subscription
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

  return (
    <div className="h-full bg-slate-950 flex flex-col font-sans">
      <ControlPanel isRunning={botState.isRunning} onToggle={toggleBot} />
      <main className="flex-1 p-6 overflow-hidden flex flex-col gap-6 max-w-7xl mx-auto w-full">
        <Dashboard botState={botState} startupBalance={botState.balance} />
        <div className="flex flex-col lg:flex-row gap-6 flex-1 min-h-0">
            <div className="lg:w-2/3 h-full flex flex-col">
                <AssetTable botState={botState} />
            </div>
            <div className="lg:w-1/3 h-full flex flex-col">
                <LogConsole logs={logs} />
            </div>
        </div>
      </main>
    </div>
  );
};

export default App;