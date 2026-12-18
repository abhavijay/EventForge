import { env } from '../config/env.js';
import { AiDiagnosis, WebhookEventRecord } from '../models/WebhookEvent.js';
import { EndpointRecord } from '../models/Endpoint.js';

interface GeneratedPayloadResult {
  source: 'gemini' | 'heuristic';
  eventType: string;
  payload: Record<string, unknown>;
}

/**
 * Calls Google Gemini API when GEMINI_API_KEY is present; returns null on failure
 * so callers can gracefully fall back to built-in heuristics.
 */
async function callGeminiJson<T>(prompt: string): Promise<T | null> {
  if (!env.geminiApiKey) return null;

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
      }),
    });

    if (!response.ok) return null;
    const data: any = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return null;
    return JSON.parse(rawText) as T;
  } catch {
    return null;
  }
}

function heuristicDiagnosis(event: WebhookEventRecord, endpoint?: EndpointRecord | null): AiDiagnosis {
  const lastAttempt = event.attempts[event.attempts.length - 1];
  const status = lastAttempt?.statusCode;
  const errMsg = (lastAttempt?.errorMessage || event.lastError || '').toLowerCase();

  let rootCause = 'Target endpoint did not acknowledge delivery within retry budget.';
  let suggestedFix = 'Inspect receiver logs, verify endpoint availability, and replay from DLQ once healthy.';
  let severity: AiDiagnosis['severity'] = 'medium';

  if (status === 401 || status === 403) {
    rootCause = `Authentication/Signature rejection (HTTP ${status}). Receiver likely failed HMAC-SHA256 verification or rejected stale timestamps.`;
    suggestedFix = 'Confirm receiver uses the latest whsec_ secret from Endpoint settings and verifies raw JSON body against X-EventForge-Signature.';
    severity = 'high';
  } else if (status === 400 || status === 422) {
    rootCause = `Schema or validation mismatch (HTTP ${status}) on event "${event.eventType}".`;
    suggestedFix = 'Compare payload fields against receiver DTO/Zod schema and check response snippet for missing required properties.';
    severity = 'medium';
  } else if (status === 404) {
    rootCause = `Endpoint route not found (HTTP 404) at ${endpoint?.targetUrl || 'target URL'}.`;
    suggestedFix = 'Verify the webhook route path (e.g., /webhooks/stripe) is mounted and deployed on the receiver service.';
    severity = 'high';
  } else if (status === 429) {
    rootCause = 'Receiver rate-limited incoming requests (HTTP 429 Too Many Requests).';
    suggestedFix = `Lower the endpoint Rate Limit in EventForge (currently ${endpoint?.rateLimitPerSec ?? 10} req/s) so bursts are smoothed automatically.`;
    severity = 'medium';
  } else if ((status && status >= 500) || errMsg.includes('500')) {
    rootCause = `Downstream receiver server crash or unhandled exception (HTTP ${status || 500}).`;
    suggestedFix = 'Check receiver application stack trace; Circuit Breaker protects downstream recovery. Click Replay once receiver is patched.';
    severity = 'high';
  } else if (errMsg.includes('timeout') || errMsg.includes('abort') || errMsg.includes('econnrefused')) {
    rootCause = 'Network timeout or target server unreachable (ECONNREFUSED / Timeout).';
    suggestedFix = 'Ensure receiver server is running, reachable over HTTPS/HTTP, and responds with 2xx within 5 seconds before running heavy work.';
    severity = 'high';
  }

  return {
    source: 'heuristic',
    rootCause,
    suggestedFix,
    severity,
    analyzedAt: new Date(),
  };
}

export async function diagnoseFailedEvent(
  event: WebhookEventRecord,
  endpoint?: EndpointRecord | null
): Promise<AiDiagnosis> {
  const lastAttempt = event.attempts[event.attempts.length - 1];
  const prompt = `You are a senior distributed-systems SRE debugging a failed webhook delivery.
Analyze this failure and respond in JSON with keys: "rootCause" (string, concise 1-2 sentences), "suggestedFix" (string, actionable fix in 1-2 sentences), "severity" ("low" | "medium" | "high").

Context:
- Event Type: ${event.eventType}
- Status: ${event.status}
- Attempts: ${event.attemptCount}/${event.maxAttempts}
- Target URL: ${endpoint?.targetUrl || 'unknown'}
- Endpoint Rate Limit: ${endpoint?.rateLimitPerSec || 10}/sec
- Last HTTP Status: ${lastAttempt?.statusCode ?? 'none'}
- Last Latency: ${lastAttempt?.latencyMs ?? 0}ms
- Last Error: ${lastAttempt?.errorMessage || event.lastError || 'unknown'}
- Response Snippet: ${lastAttempt?.responseBodySnippet || 'none'}
- Payload Keys: ${Object.keys(event.payload || {}).join(', ')}`;

  const aiResult = await callGeminiJson<{
    rootCause?: string;
    suggestedFix?: string;
    severity?: 'low' | 'medium' | 'high';
  }>(prompt);

  if (aiResult?.rootCause && aiResult?.suggestedFix) {
    return {
      source: 'gemini',
      rootCause: aiResult.rootCause,
      suggestedFix: aiResult.suggestedFix,
      severity: aiResult.severity && ['low', 'medium', 'high'].includes(aiResult.severity) ? aiResult.severity : 'medium',
      analyzedAt: new Date(),
    };
  }

  return heuristicDiagnosis(event, endpoint);
}

export async function generateWebhookPayload(description: string): Promise<GeneratedPayloadResult> {
  const prompt = `Generate a realistic SaaS webhook event JSON for this scenario: "${description}".
Return JSON with keys: "eventType" (dot-separated lowercase like "payment.succeeded") and "payload" (a realistic JSON object with 5-8 useful fields).`;

  const aiResult = await callGeminiJson<{ eventType?: string; payload?: Record<string, unknown> }>(prompt);
  if (aiResult?.eventType && aiResult?.payload && typeof aiResult.payload === 'object') {
    return {
      source: 'gemini',
      eventType: aiResult.eventType,
      payload: aiResult.payload,
    };
  }

  const lower = description.toLowerCase();
  if (lower.includes('refund') || lower.includes('payment') || lower.includes('stripe')) {
    return {
      source: 'heuristic',
      eventType: lower.includes('fail') ? 'payment.failed' : 'payment.succeeded',
      payload: {
        transactionId: `txn_${Date.now()}`,
        customerId: 'cus_98412',
        amount: 2499,
        currency: 'INR',
        method: 'upi',
        reason: lower.includes('fail') ? 'insufficient_funds' : 'authorized',
      },
    };
  }

  if (lower.includes('order') || lower.includes('shopify') || lower.includes('cart')) {
    return {
      source: 'heuristic',
      eventType: 'order.created',
      payload: {
        orderId: `ord_${Date.now()}`,
        itemsCount: 3,
        totalAmount: 4290,
        currency: 'INR',
        shippingTier: 'express',
        customerEmail: 'customer@example.com',
      },
    };
  }

  return {
    source: 'heuristic',
    eventType: 'user.subscription.updated',
    payload: {
      userId: `usr_${Date.now()}`,
      plan: 'pro_annual',
      seats: 5,
      status: 'active',
      scenario: description.slice(0, 80),
    },
  };
}
