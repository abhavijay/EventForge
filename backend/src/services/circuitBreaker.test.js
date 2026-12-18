import { describe, it, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import { storeService } from './storeService.js';
import { canDispatchToEndpoint, recordEndpointFailure, recordEndpointSuccess, } from './circuitBreaker.js';
async function makeEndpoint() {
    return storeService.createEndpoint({
        workspace: 'test',
        name: `cb-test-${randomUUID()}`,
        targetUrl: 'http://localhost:9999/webhook',
        secret: 'whsec_test',
        rateLimitPerSec: 10,
        maxRetries: 3,
    });
}
async function fresh(id) {
    const endpoint = await storeService.getEndpointById(id);
    if (!endpoint)
        throw new Error('test endpoint missing');
    return endpoint;
}
describe('circuitBreaker', () => {
    it('trips to OPEN only after 5 consecutive failures and blocks traffic', async () => {
        const ep = await makeEndpoint();
        expect(ep.circuitState).toBe('CLOSED');
        for (let i = 1; i < 5; i += 1) {
            expect(await recordEndpointFailure(await fresh(ep.id))).toBe('CLOSED');
        }
        expect(await recordEndpointFailure(await fresh(ep.id))).toBe('OPEN');
        const decision = await canDispatchToEndpoint(await fresh(ep.id));
        expect(decision).toEqual({ allowed: false, state: 'OPEN' });
    });
    it('moves OPEN -> HALF_OPEN after the 15s cooldown', async () => {
        const ep = await makeEndpoint();
        await storeService.updateEndpoint(ep.id, {
            circuitState: 'OPEN',
            consecutiveFailures: 5,
            circuitOpenedAt: new Date(Date.now() - 16_000),
        });
        expect(await canDispatchToEndpoint(await fresh(ep.id))).toEqual({
            allowed: true,
            state: 'HALF_OPEN',
        });
        expect((await fresh(ep.id)).circuitState).toBe('HALF_OPEN');
    });
    it('stays OPEN during cooldown and re-opens immediately if a HALF_OPEN probe fails', async () => {
        const ep = await makeEndpoint();
        await storeService.updateEndpoint(ep.id, {
            circuitState: 'OPEN',
            consecutiveFailures: 5,
            circuitOpenedAt: new Date(),
        });
        expect((await canDispatchToEndpoint(await fresh(ep.id))).allowed).toBe(false);
        await storeService.updateEndpoint(ep.id, { circuitState: 'HALF_OPEN', consecutiveFailures: 0 });
        expect(await recordEndpointFailure(await fresh(ep.id))).toBe('OPEN');
    });
    it('resets counters and closes the circuit after a successful delivery', async () => {
        const ep = await makeEndpoint();
        await storeService.updateEndpoint(ep.id, {
            circuitState: 'OPEN',
            consecutiveFailures: 5,
            circuitOpenedAt: new Date(),
        });
        await recordEndpointSuccess(ep.id);
        const recovered = await fresh(ep.id);
        expect(recovered.circuitState).toBe('CLOSED');
        expect(recovered.consecutiveFailures).toBe(0);
        expect(recovered.circuitOpenedAt).toBeNull();
    });
});
