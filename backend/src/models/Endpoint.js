import mongoose, { Schema } from 'mongoose';
const EndpointSchema = new Schema({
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
}, { timestamps: true });
export const EndpointModel = mongoose.model('Endpoint', EndpointSchema);
