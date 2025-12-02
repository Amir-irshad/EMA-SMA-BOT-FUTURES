import React from 'react';
import { useBotLogic } from './hooks/useBotLogic';
import { ControlPanel } from './components/ControlPanel';
import { Dashboard } from './components/Dashboard';
import { AssetTable } from './components/AssetTable';
import { LogConsole } from './components/LogConsole';

const App: React.FC = () => {
  const { botState, initialStartBalance, logs, toggleBot, handleManualClose } = useBotLogic();

  return (
    <div className="h-full bg-slate-950 flex flex-col font-sans">
      <ControlPanel isRunning={botState.isRunning} onToggle={toggleBot} />
      <main className="flex-1 p-6 overflow-hidden flex flex-col gap-6 max-w-7xl mx-auto w-full">
        <Dashboard botState={botState} startupBalance={initialStartBalance} />
        
        <div className="flex flex-col lg:flex-row gap-6 flex-1 min-h-0">
            <div className="lg:w-2/3 h-full flex flex-col">
                <AssetTable botState={botState} onClose={handleManualClose} />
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