import { useState } from 'react';
import { BellRing, Bot, RotateCcw, Sparkles, Trash2 } from 'lucide-react';
import { api } from '../api/client.ts';
import { EventStatus, WebhookEventRecord } from '../types.ts';

interface Props {
  workspace: string;
  events: WebhookEventRecord[];
  onRefresh: () => void;
}

export function EventsDlqTab({ workspace, events, onRefresh }: Props) {
  const [filter, setFilter] = useState<'ALL' | EventStatus>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [diagnosingId, setDiagnosingId] = useState<string | null>(null);

  const filtered = filter === 'ALL' ? events : events.filter((e) => e.status === filter);
  const selected = events.find((e) => e.id === selectedId) || filtered[0] || null;
  const dlqCount = events.filter((e) => e.status === 'DEAD_LETTER').length;

  const handleDiagnose = async (eventId: string) => {
    setDiagnosingId(eventId);
    try {
      await api.diagnoseEvent(eventId);
      onRefresh();
    } finally {
      setDiagnosingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200/90 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          {(['ALL', 'DELIVERED', 'RETRYING', 'DEAD_LETTER', 'PENDING'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setFilter(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                filter === st
                  ? 'bg-[#1E3A5F] text-white shadow-xs'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200/70'
              }`}
            >
              {st === 'ALL' ? `All (${events.length})` : st.replace('_', ' ')}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {dlqCount > 0 && (
            <button
              onClick={async () => {
                await api.replayDlq(workspace);
                onRefresh();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#162C49] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Replay All DLQ ({dlqCount})
            </button>
          )}
          <button
            onClick={async () => {
              await api.clearEvents(workspace);
              setSelectedId(null);
              onRefresh();
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Logs
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6 rounded-xl border border-zinc-200/90 bg-white shadow-xs overflow-hidden">
          <div className="border-b border-zinc-100 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Delivery Stream ({filtered.length})
          </div>
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-zinc-500">No events match this filter yet.</div>
          ) : (
            <div className="max-h-[540px] divide-y divide-zinc-100 overflow-y-auto">
              {filtered.map((ev) => (
                <div
                  key={ev.id}
                  onClick={() => setSelectedId(ev.id)}
                  className={`flex items-center justify-between gap-3 px-4 py-3 text-left transition cursor-pointer ${
                    selected?.id === ev.id ? 'bg-zinc-100/80' : 'hover:bg-zinc-50'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <StatusBadge status={ev.status} />
                      <span className="truncate font-mono text-xs font-semibold text-zinc-800">{ev.eventType}</span>
                    </div>
                    <div className="truncate text-[11px] text-zinc-500">
                      Attempts: {ev.attemptCount}/{ev.maxAttempts} • Key: {ev.idempotencyKey.slice(0, 18)}...
                    </div>
                  </div>
                  <button
                    onClick={async (e) => {
                      e.stopPropagation();
                      await api.replayEvent(ev.id);
                      onRefresh();
                    }}
                    className="shrink-0 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                    title="Replay event"
                  >
                    <RotateCcw className="inline h-3 w-3 mr-1" />
                    Replay
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 rounded-xl border border-zinc-200/90 bg-white p-5 shadow-xs">
          {!selected ? (
            <div className="flex h-64 items-center justify-center text-sm text-zinc-500">
              Select an event to inspect payload, attempts, and AI Failure Doctor.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-100 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-mono text-sm font-semibold text-zinc-900">{selected.eventType}</h4>
                    <StatusBadge status={selected.status} />
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-zinc-500">ID: {selected.id}</p>
                </div>

                <button
                  onClick={() => handleDiagnose(selected.id)}
                  disabled={diagnosingId === selected.id}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-60 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5 text-zinc-300" />
                  {diagnosingId === selected.id ? 'Analyzing...' : 'AI Failure Doctor'}
                </button>
              </div>

              {selected.aiDiagnosis && (
                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-900">
                      <Bot className="h-4 w-4 text-[#1E3A5F]" />
                      AI Root-Cause Analysis ({selected.aiDiagnosis.source === 'gemini' ? 'Gemini AI' : 'Smart Heuristic'})
                    </span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold uppercase text-zinc-700 border border-zinc-200">
                      Severity: {selected.aiDiagnosis.severity}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-700">
                    <strong className="font-semibold text-zinc-900">Cause:</strong> {selected.aiDiagnosis.rootCause}
                  </p>
                  <p className="text-xs text-zinc-700">
                    <strong className="font-semibold text-zinc-900">Suggested Fix:</strong> {selected.aiDiagnosis.suggestedFix}
                  </p>
                </div>
              )}

              {selected.alertPreview && (
                <div className="rounded-xl border border-rose-200/80 bg-rose-50/50 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-900">
                    <BellRing className="h-3.5 w-3.5" />
                    Slack Alert Preview Triggered
                  </div>
                  <p className="mt-1 text-xs font-medium text-rose-900">{selected.alertPreview.title}</p>
                  <p className="mt-0.5 text-xs text-rose-800">{selected.alertPreview.message}</p>
                </div>
              )}

              <div>
                <h5 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Attempt Timeline ({selected.attempts.length})
                </h5>
                {selected.attempts.length === 0 ? (
                  <p className="text-xs text-zinc-500">Queued for initial delivery...</p>
                ) : (
                  <div className="space-y-2 max-h-40 overflow-y-auto">
                    {selected.attempts.map((a) => (
                      <div
                        key={a.attemptNumber}
                        className="rounded-lg border border-zinc-200 bg-zinc-50/70 px-3 py-2 text-xs"
                      >
                        <div className="flex items-center justify-between font-medium">
                          <span>
                            Attempt #{a.attemptNumber} •{' '}
                            <span className={a.success ? 'text-emerald-800' : 'text-rose-800'}>
                              {a.statusCode ? `HTTP ${a.statusCode}` : 'Network Error'}
                            </span>
                          </span>
                          <span className="text-zinc-500">{a.latencyMs} ms</span>
                        </div>
                        {a.errorMessage && <p className="mt-1 text-[11px] text-rose-700">{a.errorMessage}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h5 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-500">Event Payload</h5>
                <pre className="max-h-44 overflow-auto rounded-lg border border-zinc-200 bg-[#1B1F24] p-3 font-mono text-[11px] text-zinc-100">
                  {JSON.stringify(selected.payload, null, 2)}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: EventStatus }) {
  const styles: Record<EventStatus, string> = {
    DELIVERED: 'bg-emerald-50/70 text-emerald-800 border-emerald-200/80',
    RETRYING: 'bg-amber-50/70 text-amber-800 border-amber-200/80',
    DEAD_LETTER: 'bg-rose-50/70 text-rose-800 border-rose-200/80',
    PENDING: 'bg-zinc-100 text-zinc-700 border-zinc-200',
  };

  return (
    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${styles[status]}`}>
      {status.replace('_', ' ')}
    </span>
  );
}
