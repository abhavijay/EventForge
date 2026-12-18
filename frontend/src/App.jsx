import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useState } from 'react';
import { Activity, Flame, Layers, RefreshCw, Webhook } from 'lucide-react';
import { api } from './api/client';
import { OverviewTab } from './components/OverviewTab';
import { EndpointsTab } from './components/EndpointsTab';
import { EventsDlqTab } from './components/EventsDlqTab';
import { ChaosSimulatorTab } from './components/ChaosSimulatorTab';
const EMPTY_SUMMARY = {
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
    const [tab, setTab] = useState('overview');
    const [workspace, setWorkspace] = useState('all');
    const [connections, setConnections] = useState(null);
    const [summary, setSummary] = useState(EMPTY_SUMMARY);
    const [endpoints, setEndpoints] = useState([]);
    const [events, setEvents] = useState([]);
    const [simState, setSimState] = useState({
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
        }
        catch {
            setApiOffline(true);
        }
    }, [workspace]);
    useEffect(() => {
        void loadAll();
        const timer = setInterval(() => void loadAll(), 2500);
        return () => clearInterval(timer);
    }, [loadAll]);
    return (_jsxs("div", { className: "min-h-screen bg-[#F7F8FA] text-zinc-900", children: [_jsxs("header", { className: "sticky top-0 z-20 border-b border-zinc-200/90 bg-white/95 backdrop-blur-xs", children: [_jsxs("div", { className: "mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6", children: [_jsxs("div", { className: "flex items-center gap-3", children: [_jsx("div", { className: "flex h-9 w-9 items-center justify-center rounded-lg bg-[#1E3A5F] text-white shadow-xs", children: _jsx(Webhook, { className: "h-4 w-4" }) }), _jsxs("div", { children: [_jsxs("div", { className: "flex items-center gap-2", children: [_jsx("h1", { className: "text-base font-semibold tracking-tight text-zinc-900", children: "EventForge" }), _jsx("span", { className: "rounded-md bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-600 border border-zinc-200", children: "MERN + Redis + AI" })] }), _jsx("p", { className: "text-xs text-zinc-500", children: "Fault-Tolerant Webhook Delivery & Event Replay Engine" })] })] }), _jsxs("div", { className: "flex flex-wrap items-center gap-2.5", children: [connections && (_jsxs("div", { className: "hidden md:flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] text-zinc-600", children: [_jsxs("span", { children: ["DB: ", _jsx("strong", { className: "font-medium text-zinc-800", children: connections.mongoMode })] }), _jsx("span", { className: "text-zinc-300", children: "\u2022" }), _jsxs("span", { children: ["Queue: ", _jsx("strong", { className: "font-medium text-zinc-800", children: connections.redisMode })] }), _jsx("span", { className: "text-zinc-300", children: "\u2022" }), _jsxs("span", { children: ["AI: ", _jsx("strong", { className: "font-medium text-zinc-800", children: connections.aiMode })] })] })), _jsxs("select", { value: workspace, onChange: (e) => setWorkspace(e.target.value), className: "rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 focus:border-[#2451B2] focus:outline-none", children: [_jsx("option", { value: "all", children: "All Workspaces" }), _jsx("option", { value: "demo", children: "Workspace: Demo" }), _jsx("option", { value: "production", children: "Workspace: Production" }), _jsx("option", { value: "staging", children: "Workspace: Staging" })] }), _jsxs("button", { onClick: () => void loadAll(), className: "inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer", children: [_jsx(RefreshCw, { className: "h-3.5 w-3.5 text-zinc-500" }), "Sync"] })] })] }), _jsxs("nav", { className: "mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 sm:px-6", children: [_jsx(NavTab, { active: tab === 'overview', onClick: () => setTab('overview'), icon: _jsx(Activity, { className: "h-4 w-4" }), label: "Overview" }), _jsx(NavTab, { active: tab === 'endpoints', onClick: () => setTab('endpoints'), icon: _jsx(Layers, { className: "h-4 w-4" }), label: `Endpoints (${endpoints.length})` }), _jsx(NavTab, { active: tab === 'events', onClick: () => setTab('events'), icon: _jsx(Webhook, { className: "h-4 w-4" }), label: `Logs & DLQ (${summary.deadLetter > 0 ? `${summary.deadLetter} DLQ` : events.length})` }), _jsx(NavTab, { active: tab === 'simulator', onClick: () => setTab('simulator'), icon: _jsx(Flame, { className: "h-4 w-4" }), label: "Chaos Simulator" })] })] }), _jsxs("main", { className: "mx-auto max-w-7xl px-4 py-6 sm:px-6", children: [apiOffline && (_jsxs("div", { className: "mb-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800", children: ["Backend API is unreachable right now. On the live demo the free backend may be waking up \u2014", ' ', "refresh in a few seconds. Locally, start it with", ' ', _jsx("code", { className: "rounded bg-rose-100 px-1.5 py-0.5 font-mono", children: "npm run dev" }), " inside", ' ', _jsx("code", { className: "rounded bg-rose-100 px-1.5 py-0.5 font-mono", children: "backend/" }), "."] })), tab === 'overview' && (_jsx(OverviewTab, { summary: summary, events: events, onGoToSimulator: () => setTab('simulator') })), tab === 'endpoints' && (_jsx(EndpointsTab, { workspace: workspace, endpoints: endpoints, onRefresh: () => void loadAll() })), tab === 'events' && (_jsx(EventsDlqTab, { workspace: workspace, events: events, onRefresh: () => void loadAll() })), tab === 'simulator' && (_jsx(ChaosSimulatorTab, { endpoints: endpoints, simState: simState, onRefresh: () => void loadAll() }))] })] }));
}
function NavTab({ active, onClick, icon, label, }) {
    return (_jsxs("button", { onClick: onClick, className: `inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-xs font-medium whitespace-nowrap transition cursor-pointer ${active
            ? 'border-[#1E3A5F] text-zinc-900'
            : 'border-transparent text-zinc-500 hover:border-zinc-300 hover:text-zinc-800'}`, children: [icon, label] }));
}
