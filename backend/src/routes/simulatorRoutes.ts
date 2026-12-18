import crypto from 'node:crypto';
import { Router } from 'express';
import { verifyWebhookSignature } from '../services/cryptoService.js';
import { enqueueWebhookEvent } from '../services/queueService.js';
import { storeService } from '../services/storeService.js';

export type MockReceiverMode = 'healthy' | 'slow' | 'error_500' | 'rate_limit_429' | 'bad_auth_401';

interface MockReceipt {
  id: string;
  receivedAt: Date;
  eventType: string;
  verifiedSignature: boolean;
  modeUsed: MockReceiverMode;
}

let receiverMode: MockReceiverMode = 'healthy';
const recentReceipts: MockReceipt[] = [];

export const simulatorRoutes = Router();

simulatorRoutes.get('/state', (_req, res) => {
  res.json({
    mode: receiverMode,
    receivedCount: recentReceipts.length,
    recentReceipts: recentReceipts.slice(0, 15),
  });
});

simulatorRoutes.post('/mode', (req, res) => {
  const mode = req.body?.mode as MockReceiverMode;
  const allowed: MockReceiverMode[] = ['healthy', 'slow', 'error_500', 'rate_limit_429', 'bad_auth_401'];
  if (!allowed.includes(mode)) {
    res.status(400).json({ error: 'Invalid mode' });
    return;
  }
  receiverMode = mode;
  res.json({ mode: receiverMode });
});

/** Built-in mock webhook receiver with live HMAC verification & chaos modes. */
simulatorRoutes.post('/mock-receiver', async (req, res) => {
  const signature = req.header('X-EventForge-Signature') || '';
  const eventId = req.header('X-EventForge-Id') || 'unknown';
  const eventType = req.header('X-EventForge-Event') || 'unknown';

  if (receiverMode === 'slow') {
    await new Promise((r) => setTimeout(r, 1200));
  } else if (receiverMode === 'error_500') {
    res.status(500).json({ error: 'Simulated downstream database outage (HTTP 500)' });
    return;
  } else if (receiverMode === 'rate_limit_429') {
    res.status(429).json({ error: 'Simulated receiver rate limit exceeded (HTTP 429)' });
    return;
  } else if (receiverMode === 'bad_auth_401') {
    res.status(401).json({ error: 'Simulated webhook secret mismatch (HTTP 401)' });
    return;
  }

  // Verify HMAC against matching demo endpoint if present
  const endpoints = await storeService.listEndpoints();
  const demoEndpoint = endpoints.find((e) => e.targetUrl.includes('/api/simulator/mock-receiver'));
  const rawBody = JSON.stringify(req.body);
  const verifiedSignature = demoEndpoint ? verifyWebhookSignature(demoEndpoint.secret, signature, rawBody) : false;

  recentReceipts.unshift({
    id: eventId,
    receivedAt: new Date(),
    eventType,
    verifiedSignature,
    modeUsed: receiverMode,
  });
  if (recentReceipts.length > 50) recentReceipts.pop();

  res.status(200).json({ ok: true, verifiedSignature, eventId });
});

/** Fires a burst of test webhooks to showcase queuing, rate limiting & circuit breaking. */
simulatorRoutes.post('/burst', async (req, res) => {
  const count = Math.max(1, Math.min(50, Number(req.body?.count || 15)));
  const endpointId = typeof req.body?.endpointId === 'string' ? req.body.endpointId : '';
  const endpoint = await storeService.getEndpointById(endpointId);

  if (!endpoint) {
    res.status(404).json({ error: 'Endpoint not found for burst simulation' });
    return;
  }

  const eventTypes = ['payment.succeeded', 'order.created', 'invoice.paid', 'subscription.renewed'];
  const createdIds: string[] = [];

  for (let i = 0; i < count; i += 1) {
    const eventType = eventTypes[i % eventTypes.length];
    const event = await storeService.createEvent({
      workspace: endpoint.workspace,
      endpointId: endpoint.id,
      eventType,
      idempotencyKey: `sim_${Date.now()}_${i}_${crypto.randomBytes(3).toString('hex')}`,
      payload: {
        simulationBatch: true,
        sequence: i + 1,
        amount: 999 + i * 100,
        currency: 'INR',
      },
      maxAttempts: endpoint.maxRetries,
    });
    createdIds.push(event.id);
    await enqueueWebhookEvent(event);
  }

  res.status(202).json({ dispatched: createdIds.length, eventIds: createdIds });
});
