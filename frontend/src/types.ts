export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';
export type EventStatus = 'PENDING' | 'RETRYING' | 'DELIVERED' | 'DEAD_LETTER';
export type MockReceiverMode = 'healthy' | 'slow' | 'error_500' | 'rate_limit_429' | 'bad_auth_401';

export interface ConnectionStatus {
  mongoMode: 'atlas' | 'memory';
  redisMode: 'redis' | 'memory';
  aiMode: 'gemini' | 'heuristic';
}

export interface EndpointRecord {
  id: string;
  workspace: string;
  name: string;
  targetUrl: string;
  secret: string;
  rateLimitPerSec: number;
  maxRetries: number;
  enabled: boolean;
  circuitState: CircuitState;
  consecutiveFailures: number;
  circuitOpenedAt?: string | null;
  createdAt: string;
}

export interface DeliveryAttempt {
  attemptNumber: number;
  timestamp: string;
  statusCode: number | null;
  latencyMs: number;
  success: boolean;
  errorMessage?: string;
  responseBodySnippet?: string;
}

export interface AiDiagnosis {
  source: 'gemini' | 'heuristic';
  rootCause: string;
  suggestedFix: string;
  severity: 'low' | 'medium' | 'high';
  analyzedAt: string;
}

export interface AlertPreview {
  channel: 'slack' | 'discord';
  title: string;
  message: string;
  triggeredAt: string;
}

export interface WebhookEventRecord {
  id: string;
  workspace: string;
  endpointId: string;
  eventType: string;
  idempotencyKey: string;
  payload: Record<string, unknown>;
  status: EventStatus;
  attemptCount: number;
  maxAttempts: number;
  nextRetryAt?: string | null;
  lastError?: string | null;
  attempts: DeliveryAttempt[];
  aiDiagnosis?: AiDiagnosis | null;
  alertPreview?: AlertPreview | null;
  createdAt: string;
}

export interface StatsSummary {
  totalEvents: number;
  delivered: number;
  retrying: number;
  deadLetter: number;
  pending: number;
  successRate: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  activeEndpoints: number;
  openCircuits: number;
}

export interface SimulatorState {
  mode: MockReceiverMode;
  receivedCount: number;
  recentReceipts: Array<{
    id: string;
    receivedAt: string;
    eventType: string;
    verifiedSignature: boolean;
    modeUsed: MockReceiverMode;
  }>;
}
