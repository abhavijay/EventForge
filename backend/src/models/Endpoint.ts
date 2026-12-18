import mongoose, { Schema, Document } from 'mongoose';

export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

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
  circuitOpenedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface EndpointDoc extends Omit<EndpointRecord, 'id'>, Document {}

const EndpointSchema = new Schema<EndpointDoc>(
  {
    workspace: { type: String, required: true, default: 'production', index: true },
    name: { type: String, required: true, trim: true },
    targetUrl: { type: String, required: true, trim: true },
    secret: { type: String, required: true },
    rateLimitPerSec: { type: Number, default: 10, min: 1, max: 1000 },
    maxRetries: { type: Number, default: 4, min: 1, max: 10 },
    enabled: { type: Boolean, default: true },
    circuitState: { type: String, enum: ['CLOSED', 'OPEN', 'HALF_OPEN'], default: 'CLOSED' },
    consecutiveFailures: { type: Number, default: 0 },
    circuitOpenedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const EndpointModel = mongoose.model<EndpointDoc>('Endpoint', EndpointSchema);
