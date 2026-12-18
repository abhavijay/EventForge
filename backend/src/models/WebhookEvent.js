import mongoose, { Schema } from 'mongoose';
const AttemptSchema = new Schema({
    attemptNumber: { type: Number, required: true },
    timestamp: { type: Date, default: Date.now },
    statusCode: { type: Number, default: null },
    latencyMs: { type: Number, required: true },
    success: { type: Boolean, required: true },
    errorMessage: { type: String },
    responseBodySnippet: { type: String },
}, { _id: false });
const AiDiagnosisSchema = new Schema({
    source: { type: String, enum: ['gemini', 'heuristic'], required: true },
    rootCause: { type: String, required: true },
    suggestedFix: { type: String, required: true },
    severity: { type: String, enum: ['low', 'medium', 'high'], required: true },
    analyzedAt: { type: Date, default: Date.now },
}, { _id: false });
const AlertPreviewSchema = new Schema({
    channel: { type: String, enum: ['slack', 'discord'], required: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    triggeredAt: { type: Date, default: Date.now },
}, { _id: false });
const WebhookEventSchema = new Schema({
    workspace: { type: String, required: true, default: 'production', index: true },
    endpointId: { type: String, required: true, index: true },
    eventType: { type: String, required: true, index: true },
    idempotencyKey: { type: String, required: true, unique: true },
    payload: { type: Schema.Types.Mixed, required: true },
    status: {
        type: String,
        enum: ['PENDING', 'RETRYING', 'DELIVERED', 'DEAD_LETTER'],
        default: 'PENDING',
        index: true,
    },
    attemptCount: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 4 },
    nextRetryAt: { type: Date, default: null },
    lastError: { type: String, default: null },
    attempts: { type: [AttemptSchema], default: [] },
    aiDiagnosis: { type: AiDiagnosisSchema, default: null },
    alertPreview: { type: AlertPreviewSchema, default: null },
}, { timestamps: true });
export const WebhookEventModel = mongoose.model('WebhookEvent', WebhookEventSchema);
