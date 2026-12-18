import { useState } from 'react';
import { Copy, KeyRound, Plus, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { api } from '../api/client.ts';
import { CircuitState, EndpointRecord } from '../types.ts';

interface Props {
  workspace: string;
  endpoints: EndpointRecord[];
  onRefresh: () => void;
}

export function EndpointsTab({ workspace, endpoints, onRefresh }: Props) {
  const [name, setName] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [rateLimitPerSec, setRateLimitPerSec] = useState(10);
  const [maxRetries, setMaxRetries] = useState(4);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await api.createEndpoint({
        workspace: workspace === 'all' ? 'production' : workspace,
        name,
        targetUrl,
        rateLimitPerSec,
        maxRetries,
      });
      setName('');
      setTargetUrl('');
      onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const copySecret = (id: string, secret: string) => {
    void navigator.clipboard.writeText(secret);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleCreate} className="rounded-xl border border-zinc-200/90 bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900">Register Webhook Endpoint</h3>
            <p className="text-xs text-zinc-500">
              Each endpoint gets an auto-generated HMAC-SHA256 signing secret, rate limiter, and circuit breaker.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">Endpoint Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Billing Service"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-medium text-zinc-700">Target Receiver URL</label>
            <input
              required
              type="url"
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              placeholder="https://api.yourapp.com/webhooks/events"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">Rate/sec</label>
              <input
                type="number"
                min={1}
                max={1000}
                value={rateLimitPerSec}
                onChange={(e) => setRateLimitPerSec(Number(e.target.value))}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">Max Retries</label>
              <input
                type="number"
                min={1}
                max={10}
                value={maxRetries}
                onChange={(e) => setMaxRetries(Number(e.target.value))}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {error && <p className="mt-3 text-xs font-medium text-rose-700">{error}</p>}

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-4 py-2 text-sm font-medium text-white hover:bg-[#162C49] disabled:opacity-60 transition cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            {submitting ? 'Adding...' : 'Add Endpoint'}
          </button>
        </div>
      </form>

      <div className="space-y-3">
        {endpoints.map((ep) => (
          <div
            key={ep.id}
            className="flex flex-col justify-between gap-4 rounded-xl border border-zinc-200/90 bg-white p-5 shadow-xs lg:flex-row lg:items-center"
          >
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-zinc-900">{ep.name}</span>
                <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600">
                  {ep.workspace}
                </span>
                <CircuitBadge state={ep.circuitState} />
                {!ep.enabled && (
                  <span className="rounded-md bg-zinc-200 px-2 py-0.5 text-[11px] font-medium text-zinc-700">
                    Disabled
                  </span>
                )}
              </div>
              <div className="font-mono text-xs text-zinc-600">{ep.targetUrl}</div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500">
                <span>Limit: {ep.rateLimitPerSec} req/s</span>
                <span>Retries: {ep.maxRetries}</span>
                <span className="inline-flex items-center gap-1 font-mono text-zinc-600">
                  <KeyRound className="h-3.5 w-3.5 text-zinc-400" />
                  {ep.secret.slice(0, 14)}...
                  <button
                    onClick={() => copySecret(ep.id, ep.secret)}
                    className="ml-1 rounded px-1.5 py-0.5 text-[11px] font-sans font-medium text-[#1E3A5F] hover:bg-zinc-100 cursor-pointer"
                  >
                    <Copy className="inline h-3 w-3 mr-0.5" />
                    {copiedId === ep.id ? 'Copied' : 'Copy'}
                  </button>
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {ep.circuitState !== 'CLOSED' && (
                <button
                  onClick={async () => {
                    await api.patchEndpoint(ep.id, { resetCircuit: true });
                    onRefresh();
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100/70 cursor-pointer"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Reset Circuit
                </button>
              )}
              <button
                onClick={async () => {
                  await api.patchEndpoint(ep.id, { rotateSecret: true });
                  onRefresh();
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Rotate Secret
              </button>
              <button
                onClick={async () => {
                  await api.patchEndpoint(ep.id, { enabled: !ep.enabled });
                  onRefresh();
                }}
                className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                {ep.enabled ? 'Pause' : 'Enable'}
              </button>
              <button
                onClick={async () => {
                  await api.deleteEndpoint(ep.id);
                  onRefresh();
                }}
                className="rounded-lg border border-zinc-200 bg-white p-1.5 text-zinc-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                title="Delete endpoint"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function CircuitBadge({ state }: { state: CircuitState }) {
  const styles: Record<CircuitState, string> = {
    CLOSED: 'bg-emerald-50/70 text-emerald-800 border-emerald-200/80',
    OPEN: 'bg-rose-50/70 text-rose-800 border-rose-200/80',
    HALF_OPEN: 'bg-amber-50/70 text-amber-800 border-amber-200/80',
  };

  return (
    <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${styles[state]}`}>
      Circuit: {state}
    </span>
  );
}
