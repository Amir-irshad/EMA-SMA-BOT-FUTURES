import React from 'react';
import { BotState, Position } from '../types';
import { formatCurrency, formatPct } from '../utils/indicators';
import { Wallet, TrendingUp, BarChart3, Loader2, Clock } from 'lucide-react';

interface DashboardProps {
  botState: BotState;
  startupBalance: number;
}

export const Dashboard: React.FC<DashboardProps> = ({ botState, startupBalance }) => {
  
  // Loading State Logic
  const isLoading = botState.balance === 0;
  const positions = Object.values(botState.positions) as (Position | null)[];

  // Calculate Unrealized PnL (Open Positions)
  const unrealizedPnL = positions.reduce((acc, pos) => {
    if (!pos) return acc;
    if (pos.unRealizedProfit !== undefined) {
        return acc + Number(pos.unRealizedProfit);
    }
    return acc; 
  }, 0);

  const totalEquity = botState.balance + unrealizedPnL;
  const baseBalance = startupBalance > 0 ? startupBalance : (botState.balance || 1); 
  const totalPnL = totalEquity - baseBalance;
  const totalPnLPct = baseBalance > 0 ? (totalPnL / baseBalance) * 100 : 0;

  // New Metric: Daily PnL
  const dailyPnL = botState.dailyPnL || 0;

  // Render Helper
  const renderValue = (value: string | number, isCurrency = false) => {
    if (isLoading) {
      return (
        <div className="flex items-center gap-2 text-slate-500 text-sm animate-pulse">
          <Loader2 className="w-4 h-4 animate-spin" /> Fetching...
        </div>
      );
    }
    return isCurrency ? formatCurrency(value as number) : value;
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
      
      {/* Wallet Balance */}
      <div className="bg-slate-900 p-5 rounded-xl border border-slate-800 shadow-lg relative overflow-hidden group">
        <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
            <Wallet className="w-12 h-12 text-cyan-500" />
        </div>
        <p className="text-slate-400 text-xs uppercase font-medium tracking-wide">Wallet Balance</p>
        <div className="text-2xl font-bold text-white mt-1">
            {renderValue(botState.balance, true)}
        </div>
        <div className="h-1 w-12 bg-cyan-500 mt-3 rounded-full"></div>
      </div>

      {/* Total Equity */}
      <div className="bg-slate-900 p-5 rounded-xl border border-slate-800 shadow-lg relative overflow-hidden group">
        <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
            <BarChart3 className="w-12 h-12 text-emerald-500" />
        </div>
        <p className="text-slate-400 text-xs uppercase font-medium tracking-wide">Total Equity (Live)</p>
        <div className={`text-2xl font-bold mt-1 ${isLoading ? 'text-slate-500' : (totalEquity >= baseBalance ? 'text-emerald-400' : 'text-rose-400')}`}>
            {isLoading ? renderValue(0) : formatCurrency(totalEquity)}
        </div>
        <div className={`h-1 w-12 mt-3 rounded-full ${isLoading ? 'bg-slate-700' : (totalEquity >= baseBalance ? 'bg-emerald-500' : 'bg-rose-500')}`}></div>
      </div>

      {/* Total PnL (Bot Session) */}
      <div className="bg-slate-900 p-5 rounded-xl border border-slate-800 shadow-lg relative overflow-hidden group">
        <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
            <TrendingUp className="w-12 h-12 text-purple-500" />
        </div>
        <p className="text-slate-400 text-xs uppercase font-medium tracking-wide">Total PnL</p>
        <div className="flex items-baseline gap-2 mt-1">
            {isLoading ? (
               renderValue(0)
            ) : (
              <>
                <div className={`text-2xl font-bold ${totalPnL >= -0.01 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {totalPnL >= 0 ? '+' : ''}{formatCurrency(totalPnL)}
                </div>
                <span className={`text-sm font-medium ${totalPnLPct >= -0.01 ? 'text-emerald-500' : 'text-rose-500'}`}>
                    ({formatPct(totalPnLPct)})
                </span>
              </>
            )}
        </div>
        <div className="h-1 w-12 bg-purple-500 mt-3 rounded-full"></div>
      </div>

      {/* REPLACED: Last 24h PnL */}
      <div className="bg-slate-900 p-5 rounded-xl border border-slate-800 shadow-lg relative overflow-hidden group">
         <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
            <Clock className="w-12 h-12 text-amber-500" />
        </div>
        <p className="text-slate-400 text-xs uppercase font-medium tracking-wide">Last 24h PnL</p>
        <div className="flex items-baseline gap-2 mt-1">
            {isLoading ? (
                renderValue(0)
            ) : (
                <div className={`text-2xl font-bold ${dailyPnL >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                     {dailyPnL >= 0 ? '+' : ''}{formatCurrency(dailyPnL)}
                </div>
            )}
        </div>
        <div className={`h-1 w-12 mt-3 rounded-full ${dailyPnL >= 0 ? 'bg-emerald-500' : 'bg-rose-500'}`}></div>
      </div>

    </div>
  );
};