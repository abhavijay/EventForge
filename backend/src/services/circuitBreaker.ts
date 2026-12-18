import { getRedisClient } from '../config/connections.js';
import { CircuitState, EndpointRecord } from '../models/Endpoint.js';
import { storeService } from './storeService.js';

const FAILURE_THRESHOLD = 5;
const COOLDOWN_MS = 15_000;

/**
 * Evaluates if an endpoint is currently allowed to receive traffic.
 * Transitions OPEN -> HALF_OPEN automatically after the cooldown expires.
 */
export async function canDispatchToEndpoint(endpoint: EndpointRecord): Promise<{ allowed: boolean; state: CircuitState }> {
  if (endpoint.circuitState === 'CLOSED' || endpoint.circuitState === 'HALF_OPEN') {
    return { allowed: true, state: endpoint.circuitState };
  }

  const openedAt = endpoint.circuitOpenedAt ? new Date(endpoint.circuitOpenedAt).getTime() : 0;
  if (Date.now() - openedAt >= COOLDOWN_MS) {
    await storeService.updateEndpoint(endpoint.id, { circuitState: 'HALF_OPEN' });
    return { allowed: true, state: 'HALF_OPEN' };
  }

  return { allowed: false, state: 'OPEN' };
}

/** Resets failure counters and closes the circuit on a successful delivery. */
export async function recordEndpointSuccess(endpointId: string): Promise<void> {
  const redis = getRedisClient();
  if (redis) {
    await redis.del(`eventforge:cb:failures:${endpointId}`);
  }
  await storeService.updateEndpoint(endpointId, {
    circuitState: 'CLOSED',
    consecutiveFailures: 0,
    circuitOpenedAt: null,
  });
}

/** Increments consecutive failures and trips circuit to OPEN at threshold. */
export async function recordEndpointFailure(endpoint: EndpointRecord): Promise<CircuitState> {
  const redis = getRedisClient();
  let failures = endpoint.consecutiveFailures + 1;

  if (redis) {
    const key = `eventforge:cb:failures:${endpoint.id}`;
    failures = await redis.incr(key);
    await redis.expire(key, 120);
  }

  const shouldTrip = endpoint.circuitState === 'HALF_OPEN' || failures >= FAILURE_THRESHOLD;
  const nextState: CircuitState = shouldTrip ? 'OPEN' : 'CLOSED';

  await storeService.updateEndpoint(endpoint.id, {
    consecutiveFailures: failures,
    circuitState: nextState,
    circuitOpenedAt: shouldTrip ? new Date() : endpoint.circuitOpenedAt,
  });

  return nextState;
}
