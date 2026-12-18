import { useCallback, useEffect, useState } from 'react';
import { Activity, Flame, Layers, RefreshCw, Webhook } from 'lucide-react';
import { api } from './api/client.ts';
import {
  ConnectionStatus,
  EndpointRecord,
  SimulatorState,
  StatsSummary,
  WebhookEventRecord,
} from './types.ts';
import { OverviewTab } from './components/OverviewTab.tsx';
import { EndpointsTab } from './components/EndpointsTab.tsx';
import { EventsDlqTab } from './components/EventsDlqTab.tsx';
import { ChaosSimulatorTab } from './components/ChaosSimulatorTab.tsx';

type Tab = 'overview' | 'endpoints' | 'events' | 'simulator';

const EMPTY_SUMMARY: StatsSummary = {
  totalEvents: 0,
  delivered: 0,
  retrying: 0,
  deadLetter: 0,
  pending: 0,
  successRate: 100,
  avgLatencyMs: 0,
  p95LatencyMs: 0,
  activeEndpoints: 0,
  openCircuits: 0,
};

export default function App() {
  const [tab, setTab] = useState<Tab>('overview');
  const [workspace, setWorkspace] = useState<string>('all');
  const [connections, setConnections] = useState<ConnectionStatus | null>(null);
  const [summary, setSummary] = useState<StatsSummary>(EMPTY_SUMMARY);
  const [endpoints, setEndpoints] = useState<EndpointRecord[]>([]);
  const [events, setEvents] = useState<WebhookEventRecord[]>([]);
  const [simState, setSimState] = useState<SimulatorState>({
    mode: 'healthy',
    receivedCount: 0,
    recentReceipts: [],
  });
  const [apiOffline, setApiOffline] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [healthRes, epRes, evRes, statsRes, simRes] = await Promise.all([
        api.health(),
        api.listEndpoints(workspace),
        api.listEvents(workspace),
        api.getStats(workspace),
        api.getSimulatorState(),
      ]);
      setConnections(healthRes.connections);
      setEndpoints(epRes.endpoints);
      setEvents(evRes.events);
      setSummary(statsRes.summary);
      setSimState(simRes);
      setApiOffline(false);
    } catch {
      setApiOffline(true);
    }
  }, [workspace]);

  useEffect(() => {
    void loadAll();
    const timer = setInterval(() => void loadAll(), 2500);
    return () => clearInterval(timer);
  }, [loadAll]);

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-zinc-900">
      <header className="sticky top-0 z-20 border-b border-zinc-200/90 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1E3A5F] text-white shadow-xs">
              <Webhook className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold tracking-tight text-zinc-900">EventForge</h1>
                <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-600 border border-zinc-200">
                  MERN + Redis + AI
                </span>
              </div>
              <p className="text-xs text-zinc-500">Fault-Tolerant Webhook Delivery &amp; Event Replay Engine</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {connections && (
              <div className="hidden md:flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] text-zinc-600">
                <span>DB: <strong className="font-medium text-zinc-800">{connections.mongoMode}</strong></span>
                <span className="text-zinc-300">•</span>
                <span>Queue: <strong className="font-medium text-zinc-800">{connections.redisMode}</strong></span>
                <span className="text-zinc-300">•</span>
                <span>AI: <strong className="font-medium text-zinc-800">{connections.aiMode}</strong></span>
              </div>
            )}

            <select
              value={workspace}
              onChange={(e) => setWorkspace(e.target.value)}
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 focus:border-[#2451B2] focus:outline-none"
            >
              <option value="all">All Workspaces</option>
              <option value="demo">Workspace: Demo</option>
              <option value="production">Workspace: Production</option>
              <option value="staging">Workspace: Staging</option>
            </select>

            <button
              onClick={() => void loadAll()}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5 text-zinc-500" />
              Sync
            </button>
          </div>
        </div>

        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 sm:px-6">
          <NavTab active={tab === 'overview'} onClick={() => setTab('overview')} icon={<Activity className="h-4 w-4" />} label="Overview" />
          <NavTab active={tab === 'endpoints'} onClick={() => setTab('endpoints')} icon={<Layers className="h-4 w-4" />} label={`Endpoints (${endpoints.length})`} />
          <NavTab
            active={tab === 'events'}
            onClick={() => setTab('events')}
            icon={<Webhook className="h-4 w-4" />}
            label={`Logs & DLQ (${summary.deadLetter > 0 ? `${summary.deadLetter} DLQ` : events.length})`}
          />
          <NavTab active={tab === 'simulator'} onClick={() => setTab('simulator')} icon={<Flame className="h-4 w-4" />} label="Chaos Simulator" />
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {apiOffline && (
          <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
            Backend API is unreachable right now. On the live demo the free backend may be waking up —{' '}
            refresh in a few seconds. Locally, start it with{' '}
            <code className="rounded bg-rose-100 px-1.5 py-0.5 font-mono">npm run dev</code> inside{' '}
            <code className="rounded bg-rose-100 px-1.5 py-0.5 font-mono">backend/</code>.
          </div>
        )}

        {tab === 'overview' && (
          <OverviewTab summary={summary} events={events} onGoToSimulator={() => setTab('simulator')} />
        )}
        {tab === 'endpoints' && (
          <EndpointsTab workspace={workspace} endpoints={endpoints} onRefresh={() => void loadAll()} />
        )}
        {tab === 'events' && (
          <EventsDlqTab workspace={workspace} events={events} onRefresh={() => void loadAll()} />
        )}
        {tab === 'simulator' && (
          <ChaosSimulatorTab endpoints={endpoints} simState={simState} onRefresh={() => void loadAll()} />
        )}
      </main>
    </div>
  );
}

function NavTab({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-xs font-medium whitespace-nowrap transition cursor-pointer ${
        active
          ? 'border-[#1E3A5F] text-zinc-900'
          : 'border-transparent text-zinc-500 hover:border-zinc-300 hover:text-zinc-800'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
