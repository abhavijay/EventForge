import { Activity, AlertTriangle, CheckCircle2, Clock, ShieldAlert, Zap } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { StatsSummary, WebhookEventRecord } from '../types.ts';

interface Props {
  summary: StatsSummary;
  events: WebhookEventRecord[];
  onGoToSimulator: () => void;
}

export function OverviewTab({ summary, events, onGoToSimulator }: Props) {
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

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Delivery Success Rate"
          value={`${summary.successRate}%`}
          subtitle={`${summary.delivered} of ${summary.totalEvents} total events`}
          icon={<CheckCircle2 className="h-4 w-4 text-[#1F7A4C]" />}
        />
        <KpiCard
          title="p95 Delivery Latency"
          value={`${summary.p95LatencyMs} ms`}
          subtitle={`Avg ${summary.avgLatencyMs} ms across attempts`}
          icon={<Clock className="h-4 w-4 text-[#1E3A5F]" />}
        />
        <KpiCard
          title="Retrying / Dead Letter"
          value={`${summary.retrying} / ${summary.deadLetter}`}
          subtitle="Exponential backoff + DLQ safety net"
          icon={<AlertTriangle className="h-4 w-4 text-[#B45309]" />}
        />
        <KpiCard
          title="Open Circuit Breakers"
          value={String(summary.openCircuits)}
          subtitle={`${summary.activeEndpoints} active target endpoints`}
          icon={<ShieldAlert className="h-4 w-4 text-[#9F2D3A]" />}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-zinc-200/90 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900">Event Delivery Breakdown</h3>
              <p className="text-xs text-zinc-500">Live queue state across MongoDB &amp; BullMQ</p>
            </div>
            <Activity className="h-4 w-4 text-zinc-400" />
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F4F4F5" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#52525B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#71717A' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E4E4E7',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200/90 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900">Recent Attempt Latency (ms)</h3>
              <p className="text-xs text-zinc-500">Last 14 webhook delivery round-trips</p>
            </div>
            <button
              onClick={onGoToSimulator}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100 transition cursor-pointer"
            >
              <Zap className="h-3.5 w-3.5 text-[#1E3A5F]" />
              Open Chaos Simulator
            </button>
          </div>
          <div className="h-60">
            {recentLatencyData.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center rounded-lg border border-dashed border-zinc-200 bg-zinc-50/70 p-4 text-center">
                <p className="text-sm font-medium text-zinc-700">No delivery attempts recorded yet</p>
                <p className="mt-1 text-xs text-zinc-500">
                  Run a burst in Chaos Simulator to see live latency &amp; retries.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={recentLatencyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F4F4F5" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#52525B' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: '#71717A' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E4E4E7',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="latencyMs" fill="#1E3A5F" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  title,
  value,
  subtitle,
  icon,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-zinc-200/90 bg-white p-5 shadow-xs">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-zinc-500">{title}</span>
        <span className="rounded-lg border border-zinc-100 bg-zinc-50 p-2">{icon}</span>
      </div>
      <div className="mt-3 text-2xl font-semibold tracking-tight text-zinc-900">{value}</div>
      <p className="mt-1 text-xs text-zinc-500">{subtitle}</p>
    </div>
  );
}
