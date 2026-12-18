import { getRedisClient } from '../config/connections.js';

const memWindowCounters = new Map<string, { count: number; windowSec: number }>();

/**
 * Checks whether an endpoint is within its per-second delivery rate limit.
 * Uses Redis atomic INCR + EXPIRE in production, or a local 1s window map in dev mode.
 */
export async function checkRateLimit(endpointId: string, limitPerSec: number): Promise<boolean> {
  const currentSec = Math.floor(Date.now() / 1000);
  const redis = getRedisClient();

  if (redis) {
    const key = `eventforge:rl:${endpointId}:${currentSec}`;
    const count = await redis.incr(key);
    if (count === 1) {
      await redis.expire(key, 2);
    }
    return count <= limitPerSec;
  }

  const entry = memWindowCounters.get(endpointId);
  if (!entry || entry.windowSec !== currentSec) {
    memWindowCounters.set(endpointId, { count: 1, windowSec: currentSec });
    return true;
  }
  entry.count += 1;
  return entry.count <= limitPerSec;
}
