import React from 'react';
import { BotState, PositionType } from '../types';
import { MONITORED_ASSETS, MA_FAST_PERIOD, MA_SLOW_PERIOD } from '../constants';
import { formatCurrency } from '../utils/indicators';
import { TrendingUp, TrendingDown, Activity, XCircle, Search, ArrowRight, Loader2 } from 'lucide-react';

interface AssetTableProps {
  botState: BotState;
  onClose: (symbol: string) => void;
}

export const AssetTable: React.FC<AssetTableProps> = ({ botState, onClose }) => {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-lg flex flex-col h-full">
      <div className="p-4 border-b border-slate-800 flex items-center gap-2 bg-slate-900/50">
        <Activity className="w-5 h-5 text-cyan-400" />
        <h2 className="font-bold text-white tracking-wide">Asset Monitoring</h2>
        <span className="ml-auto text-xs bg-slate-800 text-slate-400 px-2 py-1 rounded">
          Live Data: Binance API
        </span>
      </div>
      
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-950/50 text-xs uppercase text-slate-500 font-semibold tracking-wider border-b border-slate-800">
              <th className="p-4">Asset</th>
              <th className="p-4 text-right">Price (Mark)</th>
              <th className="p-4 text-center">Bot Status</th>
              <th className="p-4 text-right">Entry Price</th>
              <th className="p-4 text-right">Unrealized PnL (ROI)</th>
              <th className="p-4 text-center">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/50 text-sm">
            {MONITORED_ASSETS.map((symbol) => {
              const pos = botState.positions[symbol];
              const market = botState.marketData[symbol];
              
              // 1. USE MARK PRICE (Strictly match Binance PnL logic)
              const displayPrice = pos ? pos.markPrice : (market?.price || 0);

              const fastMA = market?.fastMA || 0;
              const slowMA = market?.slowMA || 0;
              const isBullish = fastMA > slowMA;

              // 2. USE API PNL DIRECTLY (Fixes the Mismatch)
              // We do NOT calculate it locally. We take exactly what Binance says.
              const pnlValue = pos ? Number(pos.unRealizedProfit) : 0;
              
              // Calculate ROI only for display, using API data
              let roePct = 0;
              if (pos) {
                  // Binance Formula: PnL / (Entry * Qty / Lev)
                  const initialMargin = (pos.entryPrice * pos.quantity) / (pos.leverage || 20);
                  if (initialMargin > 0) roePct = (pnlValue / initialMargin) * 100;
              }

              return (
                <tr key={symbol} className="hover:bg-slate-800/30 transition-colors">
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs ${
                        symbol.includes('BTC') ? 'bg-orange-500/20 text-orange-500' :
                        symbol.includes('ETH') ? 'bg-indigo-500/20 text-indigo-500' :
                        'bg-teal-500/20 text-teal-500'
                      }`}>
                        {symbol.replace('USDT', '')}
                      </div>
                      <div>
                        <p className="font-bold text-slate-200">{symbol}</p>
                        {pos && <p className="text-xs text-slate-500">Lev: {pos.leverage}x</p>}
                      </div>
                    </div>
                  </td>

                  <td className="p-4 text-right font-mono text-slate-300">
                    {displayPrice > 0 ? formatCurrency(displayPrice) : <Loader2 className="w-3 h-3 animate-spin inline" />}
                  </td>

                  <td className="p-4 text-center">
                    {pos ? (
                        <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${
                            pos.type === PositionType.LONG 
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' 
                            : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                        }`}>
                            {pos.type === PositionType.LONG ? <TrendingUp className="w-3 h-3"/> : <TrendingDown className="w-3 h-3"/>}
                            {pos.type}
                        </div>
                    ) : botState.isRunning && fastMA > 0 ? (
                        <div className="flex flex-col items-center gap-1">
                             <div className="flex items-center gap-1.5 text-xs text-slate-300 bg-slate-800/50 px-2 py-0.5 rounded border border-slate-700/50">
                                 <Search className="w-3 h-3 text-cyan-400 animate-pulse" />
                                 <span>Scanning</span>
                             </div>
                             <div className="flex items-center gap-2 text-[10px] font-mono mt-1 opacity-70">
                                <span className={isBullish ? 'text-emerald-400' : 'text-slate-400'}>E:{fastMA.toFixed(1)}</span>
                                <ArrowRight className="w-3 h-3 text-slate-600" />
                                <span className={!isBullish ? 'text-rose-400' : 'text-slate-400'}>S:{slowMA.toFixed(1)}</span>
                             </div>
                        </div>
                    ) : <span className="text-slate-500 text-xs">Waiting...</span>}
                  </td>

                  <td className="p-4 text-right font-mono text-slate-400">
                    {pos ? formatCurrency(pos.entryPrice) : '-'}
                  </td>

                  <td className="p-4 text-right">
                    {pos ? (
                        <div className="flex flex-col items-end">
                            {/* STRICT MATCH: Shows API value, not calculated value */}
                            <span className={`font-bold ${pnlValue >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                {pnlValue >= 0 ? '+' : ''}{formatCurrency(pnlValue)}
                            </span>
                            <span className={`text-xs ${roePct >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                                ({roePct.toFixed(2)}%)
                            </span>
                        </div>
                    ) : <span className="text-slate-600">-</span>}
                  </td>

                  <td className="p-4 text-center">
                    {pos && (
                        <button 
                            onClick={() => onClose(symbol)}
                            className="bg-red-500/20 hover:bg-red-500/40 text-red-500 border border-red-500/50 p-2 rounded-lg transition-colors flex items-center justify-center mx-auto"
                        >
                            <XCircle className="w-4 h-4" />
                        </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};