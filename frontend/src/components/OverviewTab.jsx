import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Activity, AlertTriangle, CheckCircle2, Clock, ShieldAlert, Zap } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
export function OverviewTab({ summary, events, onGoToSimulator }) {
    const statusChartData = [
        { name: 'Delivered', count: summary.delivered, fill: '#1F7A4C' },
        { name: 'Retrying', count: summary.retrying, fill: '#B45309' },
        { name: 'Dead Letter', count: summary.deadLetter, fill: '#9F2D3A' },
        { name: 'Pending', count: summary.pending, fill: '#1E3A5F' },
    ];
    const recentLatencyData = events
        .slice(0, 14)
        .reverse()
        .map((ev, idx) => {
        const last = ev.attempts[ev.attempts.length - 1];
        return {
            label: `#${idx + 1}`,
            latencyMs: last?.latencyMs ?? 0,
        };
    });
    return (_jsxs("div", { className: "space-y-6", children: [_jsxs("div", { className: "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4", children: [_jsx(KpiCard, { title: "Delivery Success Rate", value: `${summary.successRate}%`, subtitle: `${summary.delivered} of ${summary.totalEvents} total events`, icon: _jsx(CheckCircle2, { className: "h-4 w-4 text-[#1F7A4C]" }) }), _jsx(KpiCard, { title: "p95 Delivery Latency", value: `${summary.p95LatencyMs} ms`, subtitle: `Avg ${summary.avgLatencyMs} ms across attempts`, icon: _jsx(Clock, { className: "h-4 w-4 text-[#1E3A5F]" }) }), _jsx(KpiCard, { title: "Retrying / Dead Letter", value: `${summary.retrying} / ${summary.deadLetter}`, subtitle: "Exponential backoff + DLQ safety net", icon: _jsx(AlertTriangle, { className: "h-4 w-4 text-[#B45309]" }) }), _jsx(KpiCard, { title: "Open Circuit Breakers", value: String(summary.openCircuits), subtitle: `${summary.activeEndpoints} active target endpoints`, icon: _jsx(ShieldAlert, { className: "h-4 w-4 text-[#9F2D3A]" }) })] }), _jsxs("div", { className: "grid grid-cols-1 gap-6 lg:grid-cols-2", children: [_jsxs("div", { className: "rounded-xl border border-zinc-200/90 bg-white p-5 shadow-xs", children: [_jsxs("div", { className: "mb-4 flex items-center justify-between", children: [_jsxs("div", { children: [_jsx("h3", { className: "text-sm font-semibold text-zinc-900", children: "Event Delivery Breakdown" }), _jsx("p", { className: "text-xs text-zinc-500", children: "Live queue state across MongoDB & BullMQ" })] }), _jsx(Activity, { className: "h-4 w-4 text-zinc-400" })] }), _jsx("div", { className: "h-60", children: _jsx(ResponsiveContainer, { width: "100%", height: "100%", children: _jsxs(BarChart, { data: statusChartData, children: [_jsx(CartesianGrid, { strokeDasharray: "3 3", stroke: "#F4F4F5", vertical: false }), _jsx(XAxis, { dataKey: "name", tick: { fontSize: 12, fill: '#52525B' }, axisLine: false, tickLine: false }), _jsx(YAxis, { allowDecimals: false, tick: { fontSize: 12, fill: '#71717A' }, axisLine: false, tickLine: false }), _jsx(Tooltip, { contentStyle: {
                                                    borderRadius: '8px',
                                                    border: '1px solid #E4E4E7',
                                                    fontSize: '12px',
                                                } }), _jsx(Bar, { dataKey: "count", radius: [5, 5, 0, 0] })] }) }) })] }), _jsxs("div", { className: "rounded-xl border border-zinc-200/90 bg-white p-5 shadow-xs", children: [_jsxs("div", { className: "mb-4 flex items-center justify-between", children: [_jsxs("div", { children: [_jsx("h3", { className: "text-sm font-semibold text-zinc-900", children: "Recent Attempt Latency (ms)" }), _jsx("p", { className: "text-xs text-zinc-500", children: "Last 14 webhook delivery round-trips" })] }), _jsxs("button", { onClick: onGoToSimulator, className: "inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100 transition cursor-pointer", children: [_jsx(Zap, { className: "h-3.5 w-3.5 text-[#1E3A5F]" }), "Open Chaos Simulator"] })] }), _jsx("div", { className: "h-60", children: recentLatencyData.length === 0 ? (_jsxs("div", { className: "flex h-full flex-col items-center justify-center rounded-lg border border-dashed border-zinc-200 bg-zinc-50/70 p-4 text-center", children: [_jsx("p", { className: "text-sm font-medium text-zinc-700", children: "No delivery attempts recorded yet" }), _jsx("p", { className: "mt-1 text-xs text-zinc-500", children: "Run a burst in Chaos Simulator to see live latency & retries." })] })) : (_jsx(ResponsiveContainer, { width: "100%", height: "100%", children: _jsxs(BarChart, { data: recentLatencyData, children: [_jsx(CartesianGrid, { strokeDasharray: "3 3", stroke: "#F4F4F5", vertical: false }), _jsx(XAxis, { dataKey: "label", tick: { fontSize: 12, fill: '#52525B' }, axisLine: false, tickLine: false }), _jsx(YAxis, { tick: { fontSize: 12, fill: '#71717A' }, axisLine: false, tickLine: false }), _jsx(Tooltip, { contentStyle: {
                                                    borderRadius: '8px',
                                                    border: '1px solid #E4E4E7',
                                                    fontSize: '12px',
                                                } }), _jsx(Bar, { dataKey: "latencyMs", fill: "#1E3A5F", radius: [5, 5, 0, 0] })] }) })) })] })] })] }));
}
function KpiCard({ title, value, subtitle, icon, }) {
    return (_jsxs("div", { className: "rounded-xl border border-zinc-200/90 bg-white p-5 shadow-xs", children: [_jsxs("div", { className: "flex items-center justify-between", children: [_jsx("span", { className: "text-xs font-medium text-zinc-500", children: title }), _jsx("span", { className: "rounded-lg border border-zinc-100 bg-zinc-50 p-2", children: icon })] }), _jsx("div", { className: "mt-3 text-2xl font-semibold tracking-tight text-zinc-900", children: value }), _jsx("p", { className: "mt-1 text-xs text-zinc-500", children: subtitle })] }));
}
