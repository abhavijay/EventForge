import { describe, it, expect, vi, afterEach } from 'vitest';
import { randomUUID } from 'node:crypto';
import { computeBackoffDelayMs, isDuplicateIdempotencyKey, replayWebhookEvent, } from './queueService.js';
import { storeService } from './storeService.js';
afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
});
describe('isDuplicateIdempotencyKey', () => {
    it('blocks duplicates and expires the key after 24 hours', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
        const key = `idem-${randomUUID()}`;
        expect(await isDuplicateIdempotencyKey(key)).toBe(false);
        expect(await isDuplicateIdempotencyKey(key)).toBe(true);
        expect(await isDuplicateIdempotencyKey(`${key}-other`)).toBe(false);
        vi.setSystemTime(new Date('2026-01-02T00:00:01.000Z'));
        expect(await isDuplicateIdempotencyKey(key)).toBe(false);
    });
});
describe('computeBackoffDelayMs', () => {
    it('caps at 30s base and keeps jitter within 0-25%', () => {
        for (const attempt of [1, 2, 3, 4]) {
            const base = Math.min(2000 * 2 ** (attempt - 1), 30_000);
            const delay = computeBackoffDelayMs(attempt);
            expect(delay).toBeGreaterThanOrEqual(base);
            expect(delay).toBeLessThanOrEqual(base * 1.25);
        }
        const capped = computeBackoffDelayMs(20);
        expect(capped).toBeGreaterThanOrEqual(30_000);
        expect(capped).toBeLessThanOrEqual(37_500);
    });
});
describe('replayWebhookEvent', () => {
    it('resets DLQ state and attempt counters before requeueing', async () => {
        vi.useFakeTimers();
        const endpoint = await storeService.createEndpoint({
            workspace: 'test',
            name: `replay-test-${randomUUID()}`,
            targetUrl: 'http://localhost:9999/webhook',
            secret: 'whsec_test',
            rateLimitPerSec: 10,
            maxRetries: 2,
        });
        const event = await storeService.createEvent({
            workspace: 'test',
            endpointId: endpoint.id,
            eventType: 'order.created',
            idempotencyKey: `replay-${randomUUID()}`,
            payload: { orderId: 'ORD_TEST' },
            maxAttempts: 3,
        });
        await storeService.updateEvent(event.id, {
            status: 'DEAD_LETTER',
            attemptCount: 3,
            lastError: 'HTTP 500',
            alertPreview: {
                channel: 'slack',
                title: '[EventForge Alert] order.created moved to DLQ',
                message: 'Check AI diagnosis and replay.',
                triggeredAt: new Date(),
            },
        });
        const dead = await storeService.getEventById(event.id);
        if (!dead)
            throw new Error('test event missing');
        const replayed = await replayWebhookEvent(dead);
        expect(replayed?.status).toBe('PENDING');
        expect(replayed?.attemptCount).toBe(0);
        expect(replayed?.lastError).toBeNull();
        expect(replayed?.alertPreview).toBeNull();
    });
});
