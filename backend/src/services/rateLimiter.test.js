import { describe, it, expect, vi, afterEach } from 'vitest';
import { randomUUID } from 'node:crypto';
import { checkRateLimit } from './rateLimiter.js';
afterEach(() => {
    vi.useRealTimers();
});
describe('checkRateLimit (in-memory window)', () => {
    it('allows up to N requests per second and blocks the next one', async () => {
        const endpointId = `rl-${randomUUID()}`;
        expect(await checkRateLimit(endpointId, 2)).toBe(true);
        expect(await checkRateLimit(endpointId, 2)).toBe(true);
        expect(await checkRateLimit(endpointId, 2)).toBe(false);
        // Independent endpoints have independent counters.
        expect(await checkRateLimit(`${endpointId}-other`, 2)).toBe(true);
    });
    it('resets the counter in a new 1-second window', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
        const endpointId = `rl-window-${randomUUID()}`;
        expect(await checkRateLimit(endpointId, 1)).toBe(true);
        expect(await checkRateLimit(endpointId, 1)).toBe(false);
        vi.setSystemTime(new Date('2026-01-01T00:00:01.500Z'));
        expect(await checkRateLimit(endpointId, 1)).toBe(true);
    });
});
