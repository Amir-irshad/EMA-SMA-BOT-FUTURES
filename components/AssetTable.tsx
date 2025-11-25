import React from 'react';
import { BotState, CoinSymbol, PositionType, BotStatus } from '../types';
import { formatCurrency, formatPct } from '../utils/indicators';
import { TrendingUp, TrendingDown, Activity, Clock } from 'lucide-react';

interface AssetTableProps {
  botState: BotState;
}

export const AssetTable: React.FC<AssetTableProps> = ({ botState }) => {
  const assets = [CoinSymbol.BTC, CoinSymbol.ETH, CoinSymbol.SOL];

  const getStatusColor = (status: BotStatus) => {
    switch (status) {
      case BotStatus.IN_LONG: return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20';
      case BotStatus.IN_SHORT: return 'text-rose-400 bg-rose-500/10 border-rose-500/20';
      case BotStatus.WAITING: return 'text-amber-400 bg-amber-500/10 border-amber-500/20';
      default: return 'text-slate-400 bg-slate-500/10 border-slate-500/20';
    }
  };

  const getRowData = (symbol: CoinSymbol) => {
    const market = botState.marketData[symbol];
    const position = botState.positions[symbol];
    const price = market?.price || 0;
    
    let status = BotStatus.MONITORING;
    let pnl = 0;
    let pnlPct = 0;
    let entry = 0;

    if (position) {
      status = position.type === PositionType.LONG ? BotStatus.IN_LONG : BotStatus.IN_SHORT;
      entry = position.entryPrice;
      const rawPnl = position.type === PositionType.LONG 
        ? (price - entry) * position.quantity
        : (entry - price) * position.quantity;
      
      pnl = rawPnl;
      // PnL % based on Initial Margin
      pnlPct = (rawPnl / position.initialMargin) * 100;
    } else if (market?.fastMA && market?.slowMA) {
        // If we have data but no position, we are waiting for a cross
        status = BotStatus.WAITING;
    }

    return { symbol, price, status, pnl, pnlPct, entry, market };
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xl flex-1 flex flex-col min-h-[300px]">
      <div className="p-4 border-b border-slate-800 flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
            <Activity className="w-5 h-5 text-cyan-500" />
            Asset Monitoring
        </h2>
        <span className="text-xs text-slate-500 bg-slate-800 px-2 py-1 rounded">Live Data: Binance WebSocket</span>
      </div>
      
      <div className="overflow-x-auto flex-1">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-950/50 text-slate-400 text-xs uppercase tracking-wider">
              <th className="p-4 font-medium">Asset</th>
              <th className="p-4 font-medium text-right">Current Price</th>
              <th className="p-4 font-medium text-center">Indicators (Fast/Slow)</th>
              <th className="p-4 font-medium text-center">Bot Status</th>
              <th className="p-4 font-medium text-right">Entry Price</th>
              <th className="p-4 font-medium text-right">Unrealized PnL</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {assets.map((symbol) => {
              const { price, status, pnl, pnlPct, entry, market } = getRowData(symbol);
              
              return (
                <tr key={symbol} className="hover:bg-slate-800/30 transition-colors">
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-[10px] ${
                            symbol === CoinSymbol.BTC ? 'bg-orange-500/20 text-orange-500' :
                            symbol === CoinSymbol.ETH ? 'bg-indigo-500/20 text-indigo-500' :
                            'bg-teal-500/20 text-teal-500'
                        }`}>
                            {symbol.substring(0, 3)}
                        </div>
                        <span className="font-semibold text-slate-200">{symbol}</span>
                    </div>
                  </td>
                  <td className="p-4 text-right font-mono text-slate-300">
                    {price > 0 ? formatCurrency(price) : <span className="text-slate-600">Loading...</span>}
                  </td>
                  <td className="p-4 text-center">
                    <div className="flex flex-col items-center justify-center text-xs space-y-1">
                        {market?.fastMA && market?.slowMA ? (
                             <>
                                <div className="flex items-center gap-2">
                                    <span className="text-cyan-400 font-mono">EMA(9): {market.fastMA.toFixed(2)}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="text-purple-400 font-mono">SMA(21): {market.slowMA.toFixed(2)}</span>
                                </div>
                             </>
                        ) : (
                            <span className="text-slate-600 animate-pulse">Calculating...</span>
                        )}
                    </div>
                  </td>
                  <td className="p-4 text-center">
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${getStatusColor(status)}`}>
                        {status === BotStatus.MONITORING && <Clock className="w-3 h-3" />}
                        {status === BotStatus.IN_LONG && <TrendingUp className="w-3 h-3" />}
                        {status === BotStatus.IN_SHORT && <TrendingDown className="w-3 h-3" />}
                        {status}
                    </span>
                  </td>
                  <td className="p-4 text-right font-mono text-slate-400">
                    {entry > 0 ? formatCurrency(entry) : '-'}
                  </td>
                  <td className="p-4 text-right">
                    {entry > 0 ? (
                        <div className="flex flex-col items-end">
                            <span className={`font-bold ${pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                {pnl >= 0 ? '+' : ''}{formatCurrency(pnl)}
                            </span>
                            <span className={`text-xs ${pnlPct >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                                {formatPct(pnlPct)}
                            </span>
                        </div>
                    ) : (
                        <span className="text-slate-600">-</span>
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