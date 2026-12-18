import crypto from 'node:crypto';

/** Generates a random webhook signing secret with whsec_ prefix. */
export function generateSigningSecret(): string {
  return `whsec_${crypto.randomBytes(24).toString('hex')}`;
}

/**
 * Signs a webhook payload using HMAC-SHA256 over `<timestamp>.<jsonBody>`
 * to prevent tampering and replay attacks.
 */
export function signWebhookPayload(secret: string, timestampSec: number, rawBody: string): string {
  const signedContent = `${timestampSec}.${rawBody}`;
  const digest = crypto.createHmac('sha256', secret).update(signedContent).digest('hex');
  return `t=${timestampSec},v1=${digest}`;
}

/** Timing-safe verification helper for webhook receivers. */
export function verifyWebhookSignature(
  secret: string,
  signatureHeader: string,
  rawBody: string,
  toleranceSec = 300
): boolean {
  const parts = Object.fromEntries(
    signatureHeader.split(',').map((kv) => {
      const [k, v] = kv.split('=');
      return [k?.trim(), v?.trim()];
    })
  );

  const timestampSec = Number(parts.t);
  const providedSig = parts.v1;
  if (!timestampSec || !providedSig) return false;

  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - timestampSec) > toleranceSec) return false;

  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${timestampSec}.${rawBody}`)
    .digest('hex');

  const a = Buffer.from(providedSig, 'hex');
  const b = Buffer.from(expected, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
