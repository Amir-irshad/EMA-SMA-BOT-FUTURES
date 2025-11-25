import React, { useState } from 'react';
import { Play, Square, Settings, Lock, Loader2 } from 'lucide-react';
// Import the CoinSymbol type to fix the red error lines
import { CoinSymbol } from '../types';
import { closeAllPositions } from '../services/binanceService';

interface ControlPanelProps {
  isRunning: boolean;
  onToggle: () => void;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({ isRunning, onToggle }) => {
  const [apiKey, setApiKey] = useState('');
  const [secretKey, setSecretKey] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  // This handles the "STOP" logic efficiently
  const handleMasterToggle = async () => {
    if (isRunning) {
        // --- CASE: User is clicking STOP ---
        setIsProcessing(true);
        console.log("🛑 Stop command received. Closing Binance positions...");
        
        try {
            // Fix: Cast the array as CoinSymbol[] so TypeScript is happy
            const symbolsToClose = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'] as CoinSymbol[];
            await closeAllPositions(symbolsToClose);
        } catch (error) {
            console.error("Error closing positions:", error);
        } finally {
            // 2. Stop the local React simulation
            setIsProcessing(false);
            onToggle();
        }
    } else {
        // --- CASE: User is clicking START ---
        onToggle();
    }
  };

  return (
    <div className="bg-slate-900 border-b border-slate-800 p-4 shadow-lg">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
        
        {/* Brand */}
        <div className="flex items-center gap-3">
            <div className="p-2 bg-cyan-500/10 rounded-lg border border-cyan-500/20">
                <Settings className="w-6 h-6 text-cyan-400" />
            </div>
            <div>
                <h1 className="text-xl font-bold text-white tracking-tight">QuantSim <span className="text-cyan-400">Pro</span></h1>
                <p className="text-xs text-slate-400">Real-Time Futures Crossover Engine</p>
            </div>
        </div>

        {/* Configuration Inputs */}
        <div className="flex-1 flex items-center justify-center gap-3 w-full md:w-auto">
            <div className="relative group w-full md:w-64">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Lock className="h-4 w-4 text-slate-500" />
                </div>
                <input 
                    type="text" 
                    placeholder="BINANCE_API_KEY (Optional)" 
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 text-xs text-slate-300 rounded-md py-2 pl-9 pr-3 focus:ring-1 focus:ring-cyan-500 focus:border-cyan-500 transition-all placeholder-slate-600"
                />
            </div>
            <div className="relative group w-full md:w-64">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Lock className="h-4 w-4 text-slate-500" />
                </div>
                <input 
                    type="password" 
                    placeholder="BINANCE_SECRET_KEY (Optional)" 
                    value={secretKey}
                    onChange={(e) => setSecretKey(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 text-xs text-slate-300 rounded-md py-2 pl-9 pr-3 focus:ring-1 focus:ring-cyan-500 focus:border-cyan-500 transition-all placeholder-slate-600"
                />
            </div>
        </div>

        {/* Action Button */}
        <button
            onClick={handleMasterToggle}
            disabled={isProcessing}
            className={`
                flex items-center gap-2 px-6 py-2 rounded-md font-semibold text-sm transition-all duration-300 shadow-lg
                ${isProcessing ? 'opacity-70 cursor-wait' : ''}
                ${isRunning 
                    ? 'bg-rose-500/10 text-rose-400 border border-rose-500/50 hover:bg-rose-500/20' 
                    : 'bg-cyan-500 hover:bg-cyan-400 text-slate-900 shadow-cyan-500/20'
                }
            `}
        >
            {isProcessing ? (
                <>
                    <Loader2 className="w-4 h-4 animate-spin" /> processing...
                </>
            ) : isRunning ? (
                <>
                    <Square className="w-4 h-4 fill-current" /> Stop Simulation
                </>
            ) : (
                <>
                    <Play className="w-4 h-4 fill-current" /> Start Bot Simulation
                </>
            )}
        </button>
      </div>
    </div>
  );
};