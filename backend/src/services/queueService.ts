import { Queue, Worker, Job } from 'bullmq';
import { getRedisClient } from '../config/connections.js';
import { DeliveryAttempt, WebhookEventRecord } from '../models/WebhookEvent.js';
import { storeService } from './storeService.js';
import { signWebhookPayload } from './cryptoService.js';
import { checkRateLimit } from './rateLimiter.js';
import {
  canDispatchToEndpoint,
  recordEndpointFailure,
  recordEndpointSuccess,
} from './circuitBreaker.js';

export const WEBHOOK_QUEUE_NAME = 'eventforge-webhooks';

interface WebhookJobPayload {
  eventId: string;
}

let bullQueue: Queue<WebhookJobPayload> | null = null;
let bullWorker: Worker<WebhookJobPayload> | null = null;
const memIdempotencyCache = new Map<string, number>(); // key -> expiresAtMs
const pendingMemTimers = new Set<NodeJS.Timeout>();

/** Computes exponential backoff with jitter: 2s, 4s, 8s, 16s... (+0..25% jitter). */
export function computeBackoffDelayMs(attemptNumber: number): number {
  const base = Math.min(2000 * Math.pow(2, Math.max(0, attemptNumber - 1)), 30_000);
  const jitter = Math.floor(Math.random() * base * 0.25);
  return base + jitter;
}

/** Checks and records an idempotency key for 24 hours. Returns true if duplicate. */
export async function isDuplicateIdempotencyKey(key: string): Promise<boolean> {
  const redis = getRedisClient();
  if (redis) {
    const result = await redis.set(`eventforge:idemp:${key}`, '1', 'EX', 86400, 'NX');
    return result !== 'OK';
  }

  const now = Date.now();
  const expiresAt = memIdempotencyCache.get(key);
  if (expiresAt && expiresAt > now) {
    return true;
  }
  memIdempotencyCache.set(key, now + 86_400_000);
  return false;
}

async function processWebhookDelivery(eventId: string): Promise<void> {
  const event = await storeService.getEventById(eventId);
  if (!event) return;

  const endpoint = await storeService.getEndpointById(event.endpointId);
  if (!endpoint || !endpoint.enabled) {
    await storeService.updateEvent(event.id, {
      status: 'DEAD_LETTER',
      lastError: endpoint ? 'Endpoint is disabled' : 'Endpoint not found',
    });
    return;
  }

  // 1. Circuit breaker protection
  const circuit = await canDispatchToEndpoint(endpoint);
  if (!circuit.allowed) {
    const delayMs = 5000;
    await storeService.updateEvent(event.id, {
      status: 'RETRYING',
      nextRetryAt: new Date(Date.now() + delayMs),
      lastError: 'Circuit breaker OPEN — delivery paused to protect endpoint',
    });
    await scheduleDeliveryJob(event.id, delayMs);
    return;
  }

  // 2. Per-endpoint token/window rate limiter
  const withinLimit = await checkRateLimit(endpoint.id, endpoint.rateLimitPerSec);
  if (!withinLimit) {
    const delayMs = 1100;
    await storeService.updateEvent(event.id, {
      status: 'RETRYING',
      nextRetryAt: new Date(Date.now() + delayMs),
      lastError: `Rate limit (${endpoint.rateLimitPerSec}/sec) reached — smoothed`,
    });
    await scheduleDeliveryJob(event.id, delayMs);
    return;
  }

  // 3. Sign payload with HMAC-SHA256 & deliver
  const attemptNumber = event.attemptCount + 1;
  const timestampSec = Math.floor(Date.now() / 1000);
  const rawBody = JSON.stringify({
    id: event.id,
    eventType: event.eventType,
    workspace: event.workspace,
    timestamp: timestampSec,
    data: event.payload,
  });
  const signature = signWebhookPayload(endpoint.secret, timestampSec, rawBody);

  const startedAt = Date.now();
  let statusCode: number | null = null;
  let success = false;
  let errorMessage: string | undefined;
  let responseBodySnippet: string | undefined;

  try {
    const res = await fetch(endpoint.targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-EventForge-Id': event.id,
        'X-EventForge-Event': event.eventType,
        'X-EventForge-Signature': signature,
        'X-EventForge-Attempt': String(attemptNumber),
      },
      body: rawBody,
      signal: AbortSignal.timeout(5000),
    });

    statusCode = res.status;
    const text = await res.text();
    responseBodySnippet = text.slice(0, 300);
    success = res.ok;
    if (!success) {
      errorMessage = `HTTP ${res.status}: ${responseBodySnippet || res.statusText}`;
    }
  } catch (err) {
    errorMessage = (err as Error).message || 'Network request failed';
  }

  const latencyMs = Date.now() - startedAt;
  const attemptRecord: DeliveryAttempt = {
    attemptNumber,
    timestamp: new Date(),
    statusCode,
    latencyMs,
    success,
    errorMessage,
    responseBodySnippet,
  };

  const updatedAttempts = [...event.attempts, attemptRecord];

  if (success) {
    await recordEndpointSuccess(endpoint.id);
    await storeService.updateEvent(event.id, {
      status: 'DELIVERED',
      attemptCount: attemptNumber,
      attempts: updatedAttempts,
      nextRetryAt: null,
      lastError: null,
    });
    return;
  }

  // Failure path: update circuit breaker & either schedule retry or move to DLQ
  await recordEndpointFailure(endpoint);

  if (attemptNumber < event.maxAttempts) {
    const delayMs = computeBackoffDelayMs(attemptNumber);
    await storeService.updateEvent(event.id, {
      status: 'RETRYING',
      attemptCount: attemptNumber,
      attempts: updatedAttempts,
      nextRetryAt: new Date(Date.now() + delayMs),
      lastError: errorMessage || 'Delivery failed',
    });
    await scheduleDeliveryJob(event.id, delayMs);
    return;
  }

  // Exhausted retries -> Dead-Letter Queue + Alert Preview
  await storeService.updateEvent(event.id, {
    status: 'DEAD_LETTER',
    attemptCount: attemptNumber,
    attempts: updatedAttempts,
    nextRetryAt: null,
    lastError: errorMessage || 'Max retries exhausted',
    alertPreview: {
      channel: 'slack',
      title: `[EventForge Alert] ${event.eventType} moved to DLQ`,
      message: `Endpoint "${endpoint.name}" failed ${attemptNumber} times. Last error: ${errorMessage || 'Unknown'}. Open EventForge DLQ to run AI Diagnose & Replay.`,
      triggeredAt: new Date(),
    },
  });
}

async function scheduleDeliveryJob(eventId: string, delayMs = 0): Promise<void> {
  if (bullQueue) {
    await bullQueue.add('deliver', { eventId }, { delay: delayMs, removeOnComplete: 500, removeOnFail: 500 });
    return;
  }

  const timer = setTimeout(() => {
    pendingMemTimers.delete(timer);
    void processWebhookDelivery(eventId);
  }, delayMs);
  pendingMemTimers.add(timer);
}

/** Initializes BullMQ Queue & Worker if Redis is connected; otherwise uses local timer worker. */
export function startQueueWorker(): void {
  const redis = getRedisClient();
  if (!redis) {
    console.log('[EventForge] Queue Worker ready (In-Memory async mode)');
    return;
  }

  bullQueue = new Queue<WebhookJobPayload>(WEBHOOK_QUEUE_NAME, { connection: redis as any });
  bullWorker = new Worker<WebhookJobPayload>(
    WEBHOOK_QUEUE_NAME,
    async (job: Job<WebhookJobPayload>) => {
      await processWebhookDelivery(job.data.eventId);
    },
    { connection: redis as any, concurrency: 10 }
  );

  bullWorker.on('failed', (job, err) => {
    console.error(`[EventForge] Worker job ${job?.id} error:`, err.message);
  });

  console.log('[EventForge] BullMQ Queue Worker started with Redis');
}

export async function enqueueWebhookEvent(event: WebhookEventRecord): Promise<void> {
  await scheduleDeliveryJob(event.id, 0);
}

export async function replayWebhookEvent(event: WebhookEventRecord): Promise<WebhookEventRecord | null> {
  const updated = await storeService.updateEvent(event.id, {
    status: 'PENDING',
    attemptCount: 0,
    nextRetryAt: null,
    lastError: null,
    alertPreview: null,
  });
  if (updated) {
    await scheduleDeliveryJob(updated.id, 0);
  }
  return updated;
}

export async function shutdownQueueWorker(): Promise<void> {
  for (const timer of pendingMemTimers) {
    clearTimeout(timer);
  }
  pendingMemTimers.clear();
  await bullWorker?.close();
  await bullQueue?.close();
}
