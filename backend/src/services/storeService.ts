import crypto from 'node:crypto';
import { isMongoReady } from '../config/connections.js';
import { EndpointModel, EndpointRecord } from '../models/Endpoint.js';
import { EventStatus, WebhookEventModel, WebhookEventRecord } from '../models/WebhookEvent.js';

const memEndpoints = new Map<string, EndpointRecord>();
const memEvents = new Map<string, WebhookEventRecord>();
const memIdempotencyIndex = new Map<string, string>(); // idempotencyKey -> eventId

function toEndpointRecord(doc: any): EndpointRecord {
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  return {
    id: String(obj._id || obj.id),
    workspace: obj.workspace,
    name: obj.name,
    targetUrl: obj.targetUrl,
    secret: obj.secret,
    rateLimitPerSec: obj.rateLimitPerSec,
    maxRetries: obj.maxRetries,
    enabled: obj.enabled,
    circuitState: obj.circuitState,
    consecutiveFailures: obj.consecutiveFailures,
    circuitOpenedAt: obj.circuitOpenedAt || null,
    createdAt: new Date(obj.createdAt),
    updatedAt: new Date(obj.updatedAt),
  };
}

function toEventRecord(doc: any): WebhookEventRecord {
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  return {
    id: String(obj._id || obj.id),
    workspace: obj.workspace,
    endpointId: obj.endpointId,
    eventType: obj.eventType,
    idempotencyKey: obj.idempotencyKey,
    payload: obj.payload,
    status: obj.status,
    attemptCount: obj.attemptCount,
    maxAttempts: obj.maxAttempts,
    nextRetryAt: obj.nextRetryAt || null,
    lastError: obj.lastError || null,
    attempts: obj.attempts || [],
    aiDiagnosis: obj.aiDiagnosis || null,
    alertPreview: obj.alertPreview || null,
    createdAt: new Date(obj.createdAt),
    updatedAt: new Date(obj.updatedAt),
  };
}

export const storeService = {
  async listEndpoints(workspace?: string): Promise<EndpointRecord[]> {
    const filter = workspace && workspace !== 'all' ? { workspace } : {};
    if (isMongoReady()) {
      const docs = await EndpointModel.find(filter).sort({ createdAt: -1 });
      return docs.map(toEndpointRecord);
    }
    return Array.from(memEndpoints.values())
      .filter((e) => !workspace || workspace === 'all' || e.workspace === workspace)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  },

  async getEndpointById(id: string): Promise<EndpointRecord | null> {
    if (isMongoReady()) {
      const doc = await EndpointModel.findById(id).catch(() => null);
      return doc ? toEndpointRecord(doc) : null;
    }
    return memEndpoints.get(id) || null;
  },

  async createEndpoint(
    input: Pick<EndpointRecord, 'workspace' | 'name' | 'targetUrl' | 'secret' | 'rateLimitPerSec' | 'maxRetries'>
  ): Promise<EndpointRecord> {
    if (isMongoReady()) {
      const doc = await EndpointModel.create(input);
      return toEndpointRecord(doc);
    }
    const now = new Date();
    const record: EndpointRecord = {
      id: crypto.randomUUID(),
      ...input,
      enabled: true,
      circuitState: 'CLOSED',
      consecutiveFailures: 0,
      circuitOpenedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    memEndpoints.set(record.id, record);
    return record;
  },

  async updateEndpoint(id: string, patch: Partial<EndpointRecord>): Promise<EndpointRecord | null> {
    if (isMongoReady()) {
      const doc = await EndpointModel.findByIdAndUpdate(id, { $set: patch }, { new: true });
      return doc ? toEndpointRecord(doc) : null;
    }
    const existing = memEndpoints.get(id);
    if (!existing) return null;
    const updated = { ...existing, ...patch, updatedAt: new Date() };
    memEndpoints.set(id, updated);
    return updated;
  },

  async deleteEndpoint(id: string): Promise<boolean> {
    if (isMongoReady()) {
      const res = await EndpointModel.findByIdAndDelete(id);
      return Boolean(res);
    }
    return memEndpoints.delete(id);
  },

  async findEventByIdempotencyKey(idempotencyKey: string): Promise<WebhookEventRecord | null> {
    if (isMongoReady()) {
      const doc = await WebhookEventModel.findOne({ idempotencyKey });
      return doc ? toEventRecord(doc) : null;
    }
    const id = memIdempotencyIndex.get(idempotencyKey);
    return id ? memEvents.get(id) || null : null;
  },

  async createEvent(
    input: Pick<WebhookEventRecord, 'workspace' | 'endpointId' | 'eventType' | 'idempotencyKey' | 'payload' | 'maxAttempts'>
  ): Promise<WebhookEventRecord> {
    if (isMongoReady()) {
      const doc = await WebhookEventModel.create(input);
      return toEventRecord(doc);
    }
    const now = new Date();
    const record: WebhookEventRecord = {
      id: crypto.randomUUID(),
      ...input,
      status: 'PENDING',
      attemptCount: 0,
      nextRetryAt: null,
      lastError: null,
      attempts: [],
      aiDiagnosis: null,
      alertPreview: null,
      createdAt: now,
      updatedAt: now,
    };
    memEvents.set(record.id, record);
    memIdempotencyIndex.set(record.idempotencyKey, record.id);
    return record;
  },

  async getEventById(id: string): Promise<WebhookEventRecord | null> {
    if (isMongoReady()) {
      const doc = await WebhookEventModel.findById(id).catch(() => null);
      return doc ? toEventRecord(doc) : null;
    }
    return memEvents.get(id) || null;
  },

  async listEvents(filters: { workspace?: string; status?: EventStatus; endpointId?: string; limit?: number }): Promise<WebhookEventRecord[]> {
    const limit = filters.limit || 100;
    if (isMongoReady()) {
      const query: Record<string, unknown> = {};
      if (filters.workspace && filters.workspace !== 'all') query.workspace = filters.workspace;
      if (filters.status) query.status = filters.status;
      if (filters.endpointId) query.endpointId = filters.endpointId;
      const docs = await WebhookEventModel.find(query).sort({ createdAt: -1 }).limit(limit);
      return docs.map(toEventRecord);
    }
    return Array.from(memEvents.values())
      .filter((ev) => {
        if (filters.workspace && filters.workspace !== 'all' && ev.workspace !== filters.workspace) return false;
        if (filters.status && ev.status !== filters.status) return false;
        if (filters.endpointId && ev.endpointId !== filters.endpointId) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  },

  async updateEvent(id: string, patch: Partial<WebhookEventRecord>): Promise<WebhookEventRecord | null> {
    if (isMongoReady()) {
      const doc = await WebhookEventModel.findByIdAndUpdate(id, { $set: patch }, { new: true });
      return doc ? toEventRecord(doc) : null;
    }
    const existing = memEvents.get(id);
    if (!existing) return null;
    const updated = { ...existing, ...patch, updatedAt: new Date() };
    memEvents.set(id, updated);
    return updated;
  },

  async clearMemoryEvents(workspace?: string): Promise<void> {
    if (isMongoReady()) {
      const q = workspace && workspace !== 'all' ? { workspace } : {};
      await WebhookEventModel.deleteMany(q);
      return;
    }
    for (const [id, ev] of memEvents.entries()) {
      if (!workspace || workspace === 'all' || ev.workspace === workspace) {
        memEvents.delete(id);
        memIdempotencyIndex.delete(ev.idempotencyKey);
      }
    }
  },
};
