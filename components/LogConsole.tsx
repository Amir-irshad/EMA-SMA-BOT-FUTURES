import React, { useEffect, useRef } from 'react';
import { LogEntry } from '../types';
import { Terminal, Info, AlertTriangle, CheckCircle, XCircle } from 'lucide-react';

interface LogConsoleProps {
  logs: LogEntry[];
}

export const LogConsole: React.FC<LogConsoleProps> = ({ logs }) => {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  const getIcon = (type: string) => {
    switch (type) {
      case 'success': return <CheckCircle className="w-3 h-3 text-emerald-500" />;
      case 'error': return <XCircle className="w-3 h-3 text-rose-500" />;
      case 'warning': return <AlertTriangle className="w-3 h-3 text-amber-500" />;
      default: return <Info className="w-3 h-3 text-cyan-500" />;
    }
  };

  const getLogColor = (type: string) => {
    switch (type) {
      case 'success': return 'text-emerald-400';
      case 'error': return 'text-rose-400';
      case 'warning': return 'text-amber-400';
      default: return 'text-slate-300';
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xl flex flex-col h-[300px]">
      <div className="p-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
        <h2 className="text-sm font-bold text-slate-400 flex items-center gap-2">
            <Terminal className="w-4 h-4 text-slate-500" />
            System Console
        </h2>
        <span className="text-[10px] text-slate-600 uppercase tracking-wider">Stream Output</span>
      </div>
      
      <div className="flex-1 overflow-y-auto p-4 font-mono text-xs space-y-1 console-scrollbar bg-slate-950">
        {logs.length === 0 && (
            <div className="text-slate-600 italic text-center mt-10">Waiting for system start...</div>
        )}
        {logs.map((log) => (
          <div key={log.id} className="flex gap-3 hover:bg-slate-900/50 p-1 rounded transition-colors">
            <span className="text-slate-500 shrink-0 w-20">{log.timestamp}</span>
            <span className="text-cyan-600 font-bold shrink-0 w-20">{log.symbol}</span>
            <div className="flex items-center gap-2 flex-1">
                {getIcon(log.type)}
                <span className={`font-semibold ${getLogColor(log.type)}`}>{log.action}</span>
                <span className="text-slate-500">-</span>
                <span className="text-slate-400">{log.details}</span>
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
    </div>
  );
};