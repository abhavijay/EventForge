import { describe, it, expect } from 'vitest';
import { generateSigningSecret, signWebhookPayload, verifyWebhookSignature } from './cryptoService.js';
import { computeBackoffDelayMs } from './queueService.js';
describe('cryptoService', () => {
    it('signs and verifies valid webhook payloads', () => {
        const secret = generateSigningSecret();
        expect(secret.startsWith('whsec_')).toBe(true);
        const timestampSec = Math.floor(Date.now() / 1000);
        const body = JSON.stringify({ event: 'payment.succeeded', amount: 1500 });
        const signature = signWebhookPayload(secret, timestampSec, body);
        expect(verifyWebhookSignature(secret, signature, body)).toBe(true);
        expect(verifyWebhookSignature(secret, signature, body + 'tampered')).toBe(false);
        expect(verifyWebhookSignature('whsec_wrong', signature, body)).toBe(false);
    });
    it('rejects expired timestamps beyond tolerance', () => {
        const secret = generateSigningSecret();
        const staleTimestamp = Math.floor(Date.now() / 1000) - 600;
        const body = '{"ok":true}';
        const signature = signWebhookPayload(secret, staleTimestamp, body);
        expect(verifyWebhookSignature(secret, signature, body, 300)).toBe(false);
    });
});
describe('computeBackoffDelayMs', () => {
    it('grows exponentially with bounded jitter', () => {
        const d1 = computeBackoffDelayMs(1);
        const d2 = computeBackoffDelayMs(2);
        const d3 = computeBackoffDelayMs(3);
        expect(d1).toBeGreaterThanOrEqual(2000);
        expect(d1).toBeLessThanOrEqual(2500);
        expect(d2).toBeGreaterThanOrEqual(4000);
        expect(d2).toBeLessThanOrEqual(5000);
        expect(d3).toBeGreaterThanOrEqual(8000);
        expect(d3).toBeLessThanOrEqual(10000);
    });
});
