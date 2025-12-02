import { Candle, PositionType, MarketData } from './types';
import { MA_FAST_PERIOD, MA_SLOW_PERIOD } from './constants';

interface AnalysisResult {
    signal: PositionType | null;
    fastMA: number;
    slowMA: number;
    shouldTrade: boolean;
}

export const analyzeMarket = (
    market: MarketData, 
    newCandle: Candle, // Note: This arg is technically redundant with new logic but kept for type compatibility
    hasActivePosition: boolean
): AnalysisResult => {

    const candles = market.candles; // Now we rely on the clean array from useBotLogic
    const len = candles.length;
    
    // We need at least 5 candles for EMA/SMA calculation + confirm stability
    if (len < 10) return { signal: null, fastMA: 0, slowMA: 0, shouldTrade: false };

    // 1. Calculate Indicators on the CLEAN List
    // These functions return arrays matching candle length
    const fastMA_List = calculateEMAList(candles, MA_FAST_PERIOD);
    const slowMA_List = calculateSMAList(candles, MA_SLOW_PERIOD);

    // 2. Logic: Analyze CONFIRMED CLOSED candles (Sync with TradingView)
    // List: [ ..., Closed_Candle, Live_Candle ]
    // Index: len-1 = Live/Forming | len-2 = Just Closed | len-3 = Prior Closed
    
    // Get values for the Candle that Just Closed (Confirmation Candle)
    const currentFast = fastMA_List[len - 2]; 
    const currentSlow = slowMA_List[len - 2];
    
    // Get values for the candle BEFORE the confirmation candle
    const prevFast = fastMA_List[len - 3];
    const prevSlow = slowMA_List[len - 3];

    // Detect Crossover event exactly at the moment of candle close
    const bullishCross = (prevFast < prevSlow) && (currentFast > currentSlow);
    const bearishCross = (prevFast > prevSlow) && (currentFast < currentSlow);

    let signal: PositionType | null = null;
    if (bullishCross) signal = PositionType.LONG;
    if (bearishCross) signal = PositionType.SHORT;

    let shouldTrade = false;
    
    if (signal) {
        const signalCandleTime = candles[len - 2].time;
        // Logic handles in useBotLogic via lastTradeCandleTime
        if (market.lastTradeCandleTime !== signalCandleTime) {
             shouldTrade = true;
        }
    }

    // Return the "Live" MA for UI visualization
    const uiFast = fastMA_List[len - 1] || 0;
    const uiSlow = slowMA_List[len - 1] || 0;

    return { 
        signal, 
        fastMA: uiFast, 
        slowMA: uiSlow, 
        shouldTrade 
    };
};

// -- HELPERS --

// Matches TradingView EMA (SMA Seed + Multiplier)
function calculateEMAList(candles: Candle[], period: number): number[] {
    const k = 2 / (period + 1);
    const result: number[] = [];
    if(candles.length === 0) return result;

    // 1. First calc: Simple SMA as Seed
    let sum = 0;
    for(let i=0; i<period && i<candles.length; i++) sum += candles[i].close;
    let ema = sum / period;
    
    // Push Padding (zeros) for the startup period where EMA isn't valid yet
    for(let i=0; i<period-1; i++) result.push(0);
    
    result.push(ema); // Push the seed at index [period-1]

    // 2. Recursive fill from index [period] onwards
    for (let i = period; i < candles.length; i++) {
        const close = candles[i].close;
        ema = (close * k) + (ema * (1 - k));
        result.push(ema);
    }
    return result;
}

function calculateSMAList(candles: Candle[], period: number): number[] {
    const result: number[] = [];
    // Pad initial period with zeros
    for (let i = 0; i < period - 1; i++) result.push(0);

    for (let i = period - 1; i < candles.length; i++) {
        let sum = 0;
        // Standard SMA loop
        for (let j = 0; j < period; j++) {
            sum += candles[i - j].close;
        }
        result.push(sum / period);
    }
    return result;
}