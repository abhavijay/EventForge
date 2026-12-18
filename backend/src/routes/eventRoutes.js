import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { enqueueWebhookEvent, isDuplicateIdempotencyKey, replayWebhookEvent, } from '../services/queueService.js';
import { storeService } from '../services/storeService.js';
export const eventRoutes = Router();
const ingestSchema = z.object({
    endpointId: z.string().min(1),
    eventType: z.string().min(1).max(100),
    payload: z.record(z.unknown()),
    idempotencyKey: z.string().min(1).max(128).optional(),
});
/** Ingests a webhook event idempotently and enqueues it for asynchronous delivery. */
eventRoutes.post('/', async (req, res) => {
    const parsed = ingestSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: 'Invalid event payload', details: parsed.error.flatten() });
        return;
    }
    const endpoint = await storeService.getEndpointById(parsed.data.endpointId);
    if (!endpoint) {
        res.status(404).json({ error: 'Target endpoint not found' });
        return;
    }
    const headerKey = req.header('Idempotency-Key');
    const idempotencyKey = parsed.data.idempotencyKey || headerKey || `evt_${crypto.randomUUID()}`;
    const isDupCache = await isDuplicateIdempotencyKey(idempotencyKey);
    const existing = await storeService.findEventByIdempotencyKey(idempotencyKey);
    if (isDupCache || existing) {
        res.status(200).json({
            duplicate: true,
            message: 'Duplicate idempotencyKey ignored safely',
            event: existing,
        });
        return;
    }
    const event = await storeService.createEvent({
        workspace: endpoint.workspace,
        endpointId: endpoint.id,
        eventType: parsed.data.eventType,
        idempotencyKey,
        payload: parsed.data.payload,
        maxAttempts: endpoint.maxRetries,
    });
    await enqueueWebhookEvent(event);
    res.status(202).json({ duplicate: false, event });
});
eventRoutes.get('/', async (req, res) => {
    const workspace = typeof req.query.workspace === 'string' ? req.query.workspace : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const endpointId = typeof req.query.endpointId === 'string' ? req.query.endpointId : undefined;
    const events = await storeService.listEvents({ workspace, status, endpointId, limit: 150 });
    res.json({ events });
});
eventRoutes.get('/stats', async (req, res) => {
    const workspace = typeof req.query.workspace === 'string' ? req.query.workspace : undefined;
    const events = await storeService.listEvents({ workspace, limit: 500 });
    const endpoints = await storeService.listEndpoints(workspace);
    let delivered = 0;
    let retrying = 0;
    let deadLetter = 0;
    let pending = 0;
    const latencies = [];
    for (const ev of events) {
        if (ev.status === 'DELIVERED')
            delivered += 1;
        else if (ev.status === 'RETRYING')
            retrying += 1;
        else if (ev.status === 'DEAD_LETTER')
            deadLetter += 1;
        else
            pending += 1;
        for (const attempt of ev.attempts) {
            if (attempt.latencyMs > 0)
                latencies.push(attempt.latencyMs);
        }
    }
    latencies.sort((a, b) => a - b);
    const p95LatencyMs = latencies.length > 0 ? latencies[Math.floor(latencies.length * 0.95)] || latencies[latencies.length - 1] : 0;
    const avgLatencyMs = latencies.length > 0 ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : 0;
    const finished = delivered + deadLetter;
    const successRate = finished > 0 ? Math.round((delivered / finished) * 100) : 100;
    res.json({
        summary: {
            totalEvents: events.length,
            delivered,
            retrying,
            deadLetter,
            pending,
            successRate,
            avgLatencyMs,
            p95LatencyMs,
            activeEndpoints: endpoints.filter((e) => e.enabled).length,
            openCircuits: endpoints.filter((e) => e.circuitState === 'OPEN').length,
        },
    });
});
eventRoutes.post('/:id/replay', async (req, res) => {
    const event = await storeService.getEventById(req.params.id);
    if (!event) {
        res.status(404).json({ error: 'Event not found' });
        return;
    }
    const replayed = await replayWebhookEvent(event);
    res.json({ event: replayed });
});
eventRoutes.post('/replay-dlq', async (req, res) => {
    const workspace = typeof req.body?.workspace === 'string' ? req.body.workspace : undefined;
    const dlqEvents = await storeService.listEvents({ workspace, status: 'DEAD_LETTER', limit: 200 });
    await Promise.all(dlqEvents.map((ev) => replayWebhookEvent(ev)));
    res.json({ replayedCount: dlqEvents.length });
});
eventRoutes.delete('/', async (req, res) => {
    const workspace = typeof req.query.workspace === 'string' ? req.query.workspace : undefined;
    await storeService.clearMemoryEvents(workspace);
    res.json({ cleared: true });
});
