import { useState } from 'react';
import { CheckCircle2, Flame, Send, ShieldCheck, Sparkles, Zap } from 'lucide-react';
import { api } from '../api/client.ts';
import { EndpointRecord, MockReceiverMode, SimulatorState } from '../types.ts';

interface Props {
  endpoints: EndpointRecord[];
  simState: SimulatorState;
  onRefresh: () => void;
}

const MODES: Array<{ id: MockReceiverMode; label: string; desc: string }> = [
  { id: 'healthy', label: 'Healthy (200 OK)', desc: 'Normal fast receiver + HMAC check' },
  { id: 'slow', label: 'Slow (1200ms)', desc: 'Simulates high downstream latency' },
  { id: 'error_500', label: 'Crash (HTTP 500)', desc: 'Triggers backoff retries & Circuit Breaker' },
  { id: 'rate_limit_429', label: 'Throttled (HTTP 429)', desc: 'Tests receiver rate-limit errors' },
  { id: 'bad_auth_401', label: 'Bad Secret (HTTP 401)', desc: 'Simulates signature mismatch' },
];

export function ChaosSimulatorTab({ endpoints, simState, onRefresh }: Props) {
  const [selectedEndpointId, setSelectedEndpointId] = useState<string>(endpoints[0]?.id || '');
  const [burstCount, setBurstCount] = useState(12);
  const [aiPrompt, setAiPrompt] = useState('Stripe subscription payment failed due to expired card');
  const [eventType, setEventType] = useState('payment.failed');
  const [payloadText, setPayloadText] = useState(
    JSON.stringify({ customerId: 'cus_1024', amount: 1999, currency: 'INR', reason: 'card_expired' }, null, 2)
  );
  const [idempotencyKey, setIdempotencyKey] = useState('order_key_demo_001');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const activeEndpointId = selectedEndpointId || endpoints[0]?.id || '';

  const handleGenerateAiPayload = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.generatePayload(aiPrompt);
      setEventType(res.eventType);
      setPayloadText(JSON.stringify(res.payload, null, 2));
      setIdempotencyKey(`evt_${Date.now()}`);
      setFeedback(`Generated realistic payload via ${res.source === 'gemini' ? 'Gemini AI' : 'Smart Template Engine'}.`);
    } catch (err) {
      setFeedback((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSendSingle = async () => {
    if (!activeEndpointId) {
      setFeedback('Please add an endpoint first.');
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const parsed = JSON.parse(payloadText);
      const res = await api.ingestEvent({
        endpointId: activeEndpointId,
        eventType,
        payload: parsed,
        idempotencyKey,
      });
      setFeedback(
        res.duplicate
          ? 'Duplicate blocked! Same Idempotency-Key was safely ignored by Redis/Engine.'
          : `Queued event ${res.event.id} (Click Send again with the same key to test Idempotency!)`
      );
      onRefresh();
    } catch (err) {
      setFeedback((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Chaos Receiver Controls */}
        <div className="rounded-xl border border-zinc-200/90 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900">1. Mock Receiver Chaos Switch</h3>
              <p className="text-xs text-zinc-500">
                Flip the target receiver state live to watch Circuit Breaker, Retries, and DLQ react.
              </p>
            </div>
            <Flame className="h-5 w-5 text-[#1E3A5F]" />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {MODES.map((m) => (
              <button
                key={m.id}
                onClick={async () => {
                  await api.setSimulatorMode(m.id);
                  onRefresh();
                }}
                className={`rounded-lg border p-3 text-left transition cursor-pointer ${
                  simState.mode === m.id
                    ? 'border-[#1E3A5F] bg-zinc-50 ring-1 ring-[#1E3A5F]'
                    : 'border-zinc-200 bg-white hover:bg-zinc-50'
                }`}
              >
                <div className="text-xs font-semibold text-zinc-900">{m.label}</div>
                <div className="mt-0.5 text-[11px] text-zinc-500">{m.desc}</div>
              </button>
            ))}
          </div>

          <div className="border-t border-zinc-100 pt-4 space-y-3">
            <label className="block text-xs font-medium text-zinc-700">Target Endpoint for Traffic Burst</label>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={activeEndpointId}
                onChange={(e) => setSelectedEndpointId(e.target.value)}
                className="flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
              >
                {endpoints.map((ep) => (
                  <option key={ep.id} value={ep.id}>
                    {ep.name} ({ep.circuitState})
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={50}
                value={burstCount}
                onChange={(e) => setBurstCount(Number(e.target.value))}
                className="w-20 rounded-lg border border-zinc-300 px-3 py-2 text-xs"
              />
              <button
                disabled={!activeEndpointId}
                onClick={async () => {
                  const res = await api.triggerBurst(activeEndpointId, burstCount);
                  setFeedback(`Fired burst of ${res.dispatched} webhooks! Check Overview or Event Logs.`);
                  onRefresh();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#162C49] disabled:opacity-50 cursor-pointer"
              >
                <Zap className="h-3.5 w-3.5" />
                Fire Burst
              </button>
            </div>
          </div>
        </div>

        {/* AI Payload Generator + Idempotency Test */}
        <div className="rounded-xl border border-zinc-200/90 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900">2. AI Payload Generator &amp; Idempotency Test</h3>
              <p className="text-xs text-zinc-500">
                Describe any business event, generate JSON with AI, and test duplicate protection.
              </p>
            </div>
            <Sparkles className="h-5 w-5 text-[#1E3A5F]" />
          </div>

          <div className="flex gap-2">
            <input
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="e.g. Shopify order fulfilled with tracking ID"
              className="flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
            />
            <button
              disabled={busy}
              onClick={handleGenerateAiPayload}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-2 text-xs font-medium text-white hover:bg-zinc-800 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-zinc-300" />
              Generate
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-600">Event Type</label>
              <input
                value={eventType}
                onChange={(e) => setEventType(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 px-3 py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-600">Idempotency-Key</label>
              <input
                value={idempotencyKey}
                onChange={(e) => setIdempotencyKey(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 px-3 py-1.5 font-mono text-xs"
              />
            </div>
          </div>

          <textarea
            rows={5}
            value={payloadText}
            onChange={(e) => setPayloadText(e.target.value)}
            className="w-full rounded-lg border border-zinc-300 bg-zinc-50 p-3 font-mono text-xs focus:border-[#1E3A5F] focus:outline-none"
          />

          <div className="flex items-center justify-between">
            <button
              onClick={() => setIdempotencyKey(`evt_${Date.now()}`)}
              className="text-xs font-medium text-[#1E3A5F] hover:underline cursor-pointer"
            >
              New Idempotency Key
            </button>
            <button
              disabled={busy}
              onClick={handleSendSingle}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#162C49] cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              Send Event
            </button>
          </div>

          {feedback && (
            <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-800">
              {feedback}
            </div>
          )}
        </div>
      </div>

      {/* Live Mock Receiver Receipts */}
      <div className="rounded-xl border border-zinc-200/90 bg-white p-5 shadow-xs">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#1F7A4C]" />
            <h4 className="text-sm font-semibold text-zinc-900">
              Mock Receiver Inbox ({simState.receivedCount} verified deliveries)
            </h4>
          </div>
          <span className="text-xs text-zinc-500">Current Mode: {simState.mode}</span>
        </div>

        {simState.recentReceipts.length === 0 ? (
          <p className="text-xs text-zinc-500">No deliveries received yet. Click Fire Burst above!</p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {simState.recentReceipts.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50/70 px-3 py-2">
                <div className="min-w-0">
                  <div className="truncate font-mono text-xs font-semibold text-zinc-800">{r.eventType}</div>
                  <div className="text-[11px] text-zinc-500">{new Date(r.receivedAt).toLocaleTimeString()}</div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50/70 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 border border-emerald-200/80">
                  <CheckCircle2 className="h-3 w-3" />
                  {r.verifiedSignature ? 'HMAC OK' : 'Received'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
