import {
  AiDiagnosis,
  ConnectionStatus,
  EndpointRecord,
  EventStatus,
  MockReceiverMode,
  SimulatorState,
  StatsSummary,
  WebhookEventRecord,
} from '../types.ts';

// Local dev: Vite proxy forwards /api to localhost:5000.
// Production: fall back to the deployed Render API even if VITE_API_URL is not set.
const DEFAULT_PROD_API = 'https://eventforge-api-lqcq.onrender.com';
const API_BASE = (
  import.meta.env.VITE_API_URL || (import.meta.env.PROD ? DEFAULT_PROD_API : '')
).replace(/\/$/, '');

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  health: () => request<{ service: string; status: string; connections: ConnectionStatus }>('/api/health'),

  listEndpoints: (workspace: string) =>
    request<{ endpoints: EndpointRecord[] }>(`/api/endpoints?workspace=${encodeURIComponent(workspace)}`),

  createEndpoint: (body: {
    workspace: string;
    name: string;
    targetUrl: string;
    rateLimitPerSec: number;
    maxRetries: number;
  }) => request<{ endpoint: EndpointRecord }>('/api/endpoints', { method: 'POST', body: JSON.stringify(body) }),

  patchEndpoint: (
    id: string,
    body: { enabled?: boolean; resetCircuit?: boolean; rotateSecret?: boolean; rateLimitPerSec?: number }
  ) => request<{ endpoint: EndpointRecord }>(`/api/endpoints/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),

  deleteEndpoint: (id: string) => request<{ deleted: boolean }>(`/api/endpoints/${id}`, { method: 'DELETE' }),

  listEvents: (workspace: string, status?: EventStatus) => {
    const qs = new URLSearchParams({ workspace });
    if (status) qs.set('status', status);
    return request<{ events: WebhookEventRecord[] }>(`/api/events?${qs.toString()}`);
  },

  getStats: (workspace: string) =>
    request<{ summary: StatsSummary }>(`/api/events/stats?workspace=${encodeURIComponent(workspace)}`),

  ingestEvent: (body: {
    endpointId: string;
    eventType: string;
    payload: Record<string, unknown>;
    idempotencyKey?: string;
  }) =>
    request<{ duplicate: boolean; message?: string; event: WebhookEventRecord }>('/api/events', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  replayEvent: (id: string) =>
    request<{ event: WebhookEventRecord }>(`/api/events/${id}/replay`, { method: 'POST' }),

  replayDlq: (workspace: string) =>
    request<{ replayedCount: number }>('/api/events/replay-dlq', {
      method: 'POST',
      body: JSON.stringify({ workspace }),
    }),

  clearEvents: (workspace: string) =>
    request<{ cleared: boolean }>(`/api/events?workspace=${encodeURIComponent(workspace)}`, { method: 'DELETE' }),

  diagnoseEvent: (eventId: string) =>
    request<{ diagnosis: AiDiagnosis; event: WebhookEventRecord }>(`/api/ai/diagnose/${eventId}`, {
      method: 'POST',
    }),

  generatePayload: (description: string) =>
    request<{ source: 'gemini' | 'heuristic'; eventType: string; payload: Record<string, unknown> }>(
      '/api/ai/generate-payload',
      { method: 'POST', body: JSON.stringify({ description }) }
    ),

  getSimulatorState: () => request<SimulatorState>('/api/simulator/state'),

  setSimulatorMode: (mode: MockReceiverMode) =>
    request<{ mode: MockReceiverMode }>('/api/simulator/mode', {
      method: 'POST',
      body: JSON.stringify({ mode }),
    }),

  triggerBurst: (endpointId: string, count: number) =>
    request<{ dispatched: number }>('/api/simulator/burst', {
      method: 'POST',
      body: JSON.stringify({ endpointId, count }),
    }),
};
