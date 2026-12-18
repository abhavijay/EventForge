import { describe, it, expect } from 'vitest';
import { diagnoseFailedEvent, generateWebhookPayload } from './aiService.js';
function failedEvent(statusCode, errorMessage) {
    const now = new Date();
    return {
        id: 'evt_test',
        workspace: 'test',
        endpointId: 'ep_test',
        eventType: 'payment.failed',
        idempotencyKey: 'idem_test',
        payload: { amount: 1999 },
        status: 'DEAD_LETTER',
        attemptCount: 3,
        maxAttempts: 3,
        nextRetryAt: null,
        lastError: errorMessage || `HTTP ${statusCode}`,
        attempts: [
            {
                attemptNumber: 3,
                timestamp: now,
                statusCode,
                latencyMs: 120,
                success: false,
                errorMessage,
            },
        ],
        aiDiagnosis: null,
        alertPreview: null,
        createdAt: now,
        updatedAt: now,
    };
}
// Without GEMINI_API_KEY these exercise the deterministic fallback path.
describe('AI Failure Doctor heuristic fallback', () => {
    it('diagnoses HTTP 401 as an HMAC/signature problem', async () => {
        const diagnosis = await diagnoseFailedEvent(failedEvent(401));
        expect(diagnosis.source).toBe('heuristic');
        expect(diagnosis.severity).toBe('high');
        expect(diagnosis.rootCause).toContain('Signature');
    });
    it('diagnoses HTTP 429 as receiver rate limiting', async () => {
        const diagnosis = await diagnoseFailedEvent(failedEvent(429));
        expect(diagnosis.rootCause).toContain('rate-limited');
        expect(diagnosis.suggestedFix).toContain('Rate Limit');
    });
    it('diagnoses HTTP 500 as a downstream crash', async () => {
        const diagnosis = await diagnoseFailedEvent(failedEvent(500));
        expect(diagnosis.rootCause).toContain('crash');
        expect(diagnosis.severity).toBe('high');
    });
    it('diagnoses timeouts as network unreachability', async () => {
        const diagnosis = await diagnoseFailedEvent(failedEvent(null, 'AbortError: timeout'));
        expect(diagnosis.rootCause).toContain('timeout');
    });
});
describe('AI Payload Generator heuristic fallback', () => {
    it('generates a realistic payment failure payload without Gemini', async () => {
        const result = await generateWebhookPayload('payment failed for customer');
        expect(result.source).toBe('heuristic');
        expect(result.eventType).toBe('payment.failed');
        expect(result.payload).toHaveProperty('amount');
        expect(result.payload).toHaveProperty('currency');
    });
    it('generates an order payload for shopify-like prompts', async () => {
        const result = await generateWebhookPayload('new shopify order with 3 items');
        expect(result.eventType).toBe('order.created');
        expect(result.payload).toHaveProperty('orderId');
    });
});
