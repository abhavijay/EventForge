import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { CheckCircle2, Flame, Send, ShieldCheck, Sparkles, Zap } from 'lucide-react';
import { api } from '../api/client';
const MODES = [
    { id: 'healthy', label: 'Healthy (200 OK)', desc: 'Normal fast receiver + HMAC check' },
    { id: 'slow', label: 'Slow (1200ms)', desc: 'Simulates high downstream latency' },
    { id: 'error_500', label: 'Crash (HTTP 500)', desc: 'Triggers backoff retries & Circuit Breaker' },
    { id: 'rate_limit_429', label: 'Throttled (HTTP 429)', desc: 'Tests receiver rate-limit errors' },
    { id: 'bad_auth_401', label: 'Bad Secret (HTTP 401)', desc: 'Simulates signature mismatch' },
];
export function ChaosSimulatorTab({ endpoints, simState, onRefresh }) {
    const [selectedEndpointId, setSelectedEndpointId] = useState(endpoints[0]?.id || '');
    const [burstCount, setBurstCount] = useState(12);
    const [aiPrompt, setAiPrompt] = useState('Stripe subscription payment failed due to expired card');
    const [eventType, setEventType] = useState('payment.failed');
    const [payloadText, setPayloadText] = useState(JSON.stringify({ customerId: 'cus_1024', amount: 1999, currency: 'INR', reason: 'card_expired' }, null, 2));
    const [idempotencyKey, setIdempotencyKey] = useState('order_key_demo_001');
    const [feedback, setFeedback] = useState(null);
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
        }
        catch (err) {
            setFeedback(err.message);
        }
        finally {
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
            setFeedback(res.duplicate
                ? 'Duplicate blocked! Same Idempotency-Key was safely ignored by Redis/Engine.'
                : `Queued event ${res.event.id} (Click Send again with the same key to test Idempotency!)`);
            onRefresh();
        }
        catch (err) {
            setFeedback(err.message);
        }
        finally {
            setBusy(false);
        }
    };
    return (_jsxs("div", { className: "space-y-6", children: [_jsxs("div", { className: "grid grid-cols-1 gap-6 lg:grid-cols-2", children: [_jsxs("div", { className: "rounded-xl border border-zinc-200/90 bg-white p-5 shadow-xs space-y-4", children: [_jsxs("div", { className: "flex items-center justify-between", children: [_jsxs("div", { children: [_jsx("h3", { className: "text-sm font-semibold text-zinc-900", children: "1. Mock Receiver Chaos Switch" }), _jsx("p", { className: "text-xs text-zinc-500", children: "Flip the target receiver state live to watch Circuit Breaker, Retries, and DLQ react." })] }), _jsx(Flame, { className: "h-5 w-5 text-[#1E3A5F]" })] }), _jsx("div", { className: "grid grid-cols-1 gap-2 sm:grid-cols-2", children: MODES.map((m) => (_jsxs("button", { onClick: async () => {
                                        await api.setSimulatorMode(m.id);
                                        onRefresh();
                                    }, className: `rounded-lg border p-3 text-left transition cursor-pointer ${simState.mode === m.id
                                        ? 'border-[#1E3A5F] bg-zinc-50 ring-1 ring-[#1E3A5F]'
                                        : 'border-zinc-200 bg-white hover:bg-zinc-50'}`, children: [_jsx("div", { className: "text-xs font-semibold text-zinc-900", children: m.label }), _jsx("div", { className: "mt-0.5 text-[11px] text-zinc-500", children: m.desc })] }, m.id))) }), _jsxs("div", { className: "border-t border-zinc-100 pt-4 space-y-3", children: [_jsx("label", { className: "block text-xs font-medium text-zinc-700", children: "Target Endpoint for Traffic Burst" }), _jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [_jsx("select", { value: activeEndpointId, onChange: (e) => setSelectedEndpointId(e.target.value), className: "flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none", children: endpoints.map((ep) => (_jsxs("option", { value: ep.id, children: [ep.name, " (", ep.circuitState, ")"] }, ep.id))) }), _jsx("input", { type: "number", min: 1, max: 50, value: burstCount, onChange: (e) => setBurstCount(Number(e.target.value)), className: "w-20 rounded-lg border border-zinc-300 px-3 py-2 text-xs" }), _jsxs("button", { disabled: !activeEndpointId, onClick: async () => {
                                                    const res = await api.triggerBurst(activeEndpointId, burstCount);
                                                    setFeedback(`Fired burst of ${res.dispatched} webhooks! Check Overview or Event Logs.`);
                                                    onRefresh();
                                                }, className: "inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#162C49] disabled:opacity-50 cursor-pointer", children: [_jsx(Zap, { className: "h-3.5 w-3.5" }), "Fire Burst"] })] })] })] }), _jsxs("div", { className: "rounded-xl border border-zinc-200/90 bg-white p-5 shadow-xs space-y-4", children: [_jsxs("div", { className: "flex items-center justify-between", children: [_jsxs("div", { children: [_jsx("h3", { className: "text-sm font-semibold text-zinc-900", children: "2. AI Payload Generator & Idempotency Test" }), _jsx("p", { className: "text-xs text-zinc-500", children: "Describe any business event, generate JSON with AI, and test duplicate protection." })] }), _jsx(Sparkles, { className: "h-5 w-5 text-[#1E3A5F]" })] }), _jsxs("div", { className: "flex gap-2", children: [_jsx("input", { value: aiPrompt, onChange: (e) => setAiPrompt(e.target.value), placeholder: "e.g. Shopify order fulfilled with tracking ID", className: "flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none" }), _jsxs("button", { disabled: busy, onClick: handleGenerateAiPayload, className: "inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-2 text-xs font-medium text-white hover:bg-zinc-800 cursor-pointer", children: [_jsx(Sparkles, { className: "h-3.5 w-3.5 text-zinc-300" }), "Generate"] })] }), _jsxs("div", { className: "grid grid-cols-2 gap-2", children: [_jsxs("div", { children: [_jsx("label", { className: "mb-1 block text-[11px] font-medium text-zinc-600", children: "Event Type" }), _jsx("input", { value: eventType, onChange: (e) => setEventType(e.target.value), className: "w-full rounded-lg border border-zinc-300 px-3 py-1.5 font-mono text-xs" })] }), _jsxs("div", { children: [_jsx("label", { className: "mb-1 block text-[11px] font-medium text-zinc-600", children: "Idempotency-Key" }), _jsx("input", { value: idempotencyKey, onChange: (e) => setIdempotencyKey(e.target.value), className: "w-full rounded-lg border border-zinc-300 px-3 py-1.5 font-mono text-xs" })] })] }), _jsx("textarea", { rows: 5, value: payloadText, onChange: (e) => setPayloadText(e.target.value), className: "w-full rounded-lg border border-zinc-300 bg-zinc-50 p-3 font-mono text-xs focus:border-[#1E3A5F] focus:outline-none" }), _jsxs("div", { className: "flex items-center justify-between", children: [_jsx("button", { onClick: () => setIdempotencyKey(`evt_${Date.now()}`), className: "text-xs font-medium text-[#1E3A5F] hover:underline cursor-pointer", children: "New Idempotency Key" }), _jsxs("button", { disabled: busy, onClick: handleSendSingle, className: "inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#162C49] cursor-pointer", children: [_jsx(Send, { className: "h-3.5 w-3.5" }), "Send Event"] })] }), feedback && (_jsx("div", { className: "rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-800", children: feedback }))] })] }), _jsxs("div", { className: "rounded-xl border border-zinc-200/90 bg-white p-5 shadow-xs", children: [_jsxs("div", { className: "mb-3 flex items-center justify-between", children: [_jsxs("div", { className: "flex items-center gap-2", children: [_jsx(ShieldCheck, { className: "h-4 w-4 text-[#1F7A4C]" }), _jsxs("h4", { className: "text-sm font-semibold text-zinc-900", children: ["Mock Receiver Inbox (", simState.receivedCount, " verified deliveries)"] })] }), _jsxs("span", { className: "text-xs text-zinc-500", children: ["Current Mode: ", simState.mode] })] }), simState.recentReceipts.length === 0 ? (_jsx("p", { className: "text-xs text-zinc-500", children: "No deliveries received yet. Click Fire Burst above!" })) : (_jsx("div", { className: "grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3", children: simState.recentReceipts.map((r) => (_jsxs("div", { className: "flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50/70 px-3 py-2", children: [_jsxs("div", { className: "min-w-0", children: [_jsx("div", { className: "truncate font-mono text-xs font-semibold text-zinc-800", children: r.eventType }), _jsx("div", { className: "text-[11px] text-zinc-500", children: new Date(r.receivedAt).toLocaleTimeString() })] }), _jsxs("span", { className: "inline-flex items-center gap-1 rounded-full bg-emerald-50/70 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 border border-emerald-200/80", children: [_jsx(CheckCircle2, { className: "h-3 w-3" }), r.verifiedSignature ? 'HMAC OK' : 'Received'] })] }, r.id))) }))] })] }));
}
