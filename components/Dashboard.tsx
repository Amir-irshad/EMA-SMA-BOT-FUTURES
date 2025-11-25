import React from 'react';
import { BotState, Position } from '../types';
import { formatCurrency, formatPct } from '../utils/indicators';
import { Wallet, TrendingUp, AlertCircle, BarChart3 } from 'lucide-react';

interface DashboardProps {
  botState: BotState;
  startupBalance: number; // <--- ADDED NEW PROP
}

export const Dashboard: React.FC<DashboardProps> = ({ botState, startupBalance }) => {
  // Calculate total unrealized PnL from open positions
  const positions = Object.values(botState.positions) as (Position | null)[];
  const unrealizedPnL = positions.reduce((acc, pos) => {
    if (!pos) return acc;
    const currentPrice = botState.marketData[pos.symbol]?.price || pos.entryPrice;
    const tradePnL = pos.type === 'LONG' 
        ? (currentPrice - pos.entryPrice) * pos.quantity 
        : (pos.entryPrice - currentPrice) * pos.quantity;
    return acc + tradePnL;
  }, 0);

  const totalEquity = botState.balance + unrealizedPnL;
  
  // Use Dynamic Startup Balance for accurate PnL
  // Prevent division by zero or negative logic issues if loading
  const baseBalance = startupBalance > 0 ? startupBalance : botState.balance; 
  
  const totalPnL = totalEquity - baseBalance;
  const totalPnLPct = (totalPnL / baseBalance) * 100;

  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
      <div className="bg-slate-900 p-5 rounded-xl border border-slate-800 shadow-lg relative overflow-hidden group">
        <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
            <Wallet className="w-12 h-12 text-cyan-500" />
        </div>
        <p className="text-slate-400 text-xs uppercase font-medium tracking-wide">Wallet Balance</p>
        <p className="text-2xl font-bold text-white mt-1">{formatCurrency(botState.balance)}</p>
        <div className="h-1 w-12 bg-cyan-500 mt-3 rounded-full"></div>
      </div>

      <div className="bg-slate-900 p-5 rounded-xl border border-slate-800 shadow-lg relative overflow-hidden group">
        <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
            <BarChart3 className="w-12 h-12 text-emerald-500" />
        </div>
        <p className="text-slate-400 text-xs uppercase font-medium tracking-wide">Total Equity (Live)</p>
        <p className={`text-2xl font-bold mt-1 ${totalEquity >= baseBalance ? 'text-emerald-400' : 'text-rose-400'}`}>
            {formatCurrency(totalEquity)}
        </p>
        <div className={`h-1 w-12 mt-3 rounded-full ${totalEquity >= baseBalance ? 'bg-emerald-500' : 'bg-rose-500'}`}></div>
      </div>

      <div className="bg-slate-900 p-5 rounded-xl border border-slate-800 shadow-lg relative overflow-hidden group">
        <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
            <TrendingUp className="w-12 h-12 text-purple-500" />
        </div>
        <p className="text-slate-400 text-xs uppercase font-medium tracking-wide">Total PnL</p>
        <div className="flex items-baseline gap-2 mt-1">
            <p className={`text-2xl font-bold ${totalPnL >= -0.01 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {totalPnL >= 0 ? '+' : ''}{formatCurrency(totalPnL)}
            </p>
            <span className={`text-sm font-medium ${totalPnLPct >= -0.01 ? 'text-emerald-500' : 'text-rose-500'}`}>
                ({formatPct(totalPnLPct)})
            </span>
        </div>
        <div className="h-1 w-12 bg-purple-500 mt-3 rounded-full"></div>
      </div>

      <div className="bg-slate-900 p-5 rounded-xl border border-slate-800 shadow-lg relative overflow-hidden group">
         <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
            <AlertCircle className="w-12 h-12 text-amber-500" />
        </div>
        <p className="text-slate-400 text-xs uppercase font-medium tracking-wide">Active Positions</p>
        <p className="text-2xl font-bold text-white mt-1">
            {Object.values(botState.positions).filter(Boolean).length} / 3
        </p>
        <div className="h-1 w-12 bg-amber-500 mt-3 rounded-full"></div>
      </div>
    </div>
  );
};