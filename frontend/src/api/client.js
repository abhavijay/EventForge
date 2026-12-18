// Local dev: Vite proxy forwards /api to localhost:5000.
// Production: fall back to the deployed Render API even if VITE_API_URL is not set.
const DEFAULT_PROD_API = 'https://eventforge-api-lqcq.onrender.com';
const API_BASE = (import.meta.env.VITE_API_URL || (import.meta.env.PROD ? DEFAULT_PROD_API : '')).replace(/\/$/, '');
async function request(path, init) {
    const res = await fetch(`${API_BASE}${path}`, {
        headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
        ...init,
    });
    const data = await res.json();
    if (!res.ok) {
        throw new Error(data?.error || `Request failed (${res.status})`);
    }
    return data;
}
export const api = {
    health: () => request('/api/health'),
    listEndpoints: (workspace) => request(`/api/endpoints?workspace=${encodeURIComponent(workspace)}`),
    createEndpoint: (body) => request('/api/endpoints', { method: 'POST', body: JSON.stringify(body) }),
    patchEndpoint: (id, body) => request(`/api/endpoints/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    deleteEndpoint: (id) => request(`/api/endpoints/${id}`, { method: 'DELETE' }),
    listEvents: (workspace, status) => {
        const qs = new URLSearchParams({ workspace });
        if (status)
            qs.set('status', status);
        return request(`/api/events?${qs.toString()}`);
    },
    getStats: (workspace) => request(`/api/events/stats?workspace=${encodeURIComponent(workspace)}`),
    ingestEvent: (body) => request('/api/events', {
        method: 'POST',
        body: JSON.stringify(body),
    }),
    replayEvent: (id) => request(`/api/events/${id}/replay`, { method: 'POST' }),
    replayDlq: (workspace) => request('/api/events/replay-dlq', {
        method: 'POST',
        body: JSON.stringify({ workspace }),
    }),
    clearEvents: (workspace) => request(`/api/events?workspace=${encodeURIComponent(workspace)}`, { method: 'DELETE' }),
    diagnoseEvent: (eventId) => request(`/api/ai/diagnose/${eventId}`, {
        method: 'POST',
    }),
    generatePayload: (description) => request('/api/ai/generate-payload', { method: 'POST', body: JSON.stringify({ description }) }),
    getSimulatorState: () => request('/api/simulator/state'),
    setSimulatorMode: (mode) => request('/api/simulator/mode', {
        method: 'POST',
        body: JSON.stringify({ mode }),
    }),
    triggerBurst: (endpointId, count) => request('/api/simulator/burst', {
        method: 'POST',
        body: JSON.stringify({ endpointId, count }),
    }),
};
