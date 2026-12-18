import { Router } from 'express';
import { z } from 'zod';
import { generateSigningSecret } from '../services/cryptoService.js';
import { storeService } from '../services/storeService.js';
export const endpointRoutes = Router();
const createEndpointSchema = z.object({
    workspace: z.string().min(1).max(40).default('production'),
    name: z.string().min(2).max(80),
    targetUrl: z.string().url(),
    rateLimitPerSec: z.number().int().min(1).max(1000).default(10),
    maxRetries: z.number().int().min(1).max(10).default(4),
});
endpointRoutes.get('/', async (req, res) => {
    const workspace = typeof req.query.workspace === 'string' ? req.query.workspace : undefined;
    const endpoints = await storeService.listEndpoints(workspace);
    res.json({ endpoints });
});
endpointRoutes.post('/', async (req, res) => {
    const parsed = createEndpointSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: 'Invalid endpoint payload', details: parsed.error.flatten() });
        return;
    }
    const endpoint = await storeService.createEndpoint({
        ...parsed.data,
        secret: generateSigningSecret(),
    });
    res.status(201).json({ endpoint });
});
endpointRoutes.patch('/:id', async (req, res) => {
    const { enabled, rateLimitPerSec, maxRetries, resetCircuit, rotateSecret } = req.body || {};
    const patch = {};
    if (typeof enabled === 'boolean')
        patch.enabled = enabled;
    if (typeof rateLimitPerSec === 'number')
        patch.rateLimitPerSec = Math.max(1, Math.min(1000, rateLimitPerSec));
    if (typeof maxRetries === 'number')
        patch.maxRetries = Math.max(1, Math.min(10, maxRetries));
    if (resetCircuit === true) {
        patch.circuitState = 'CLOSED';
        patch.consecutiveFailures = 0;
        patch.circuitOpenedAt = null;
    }
    if (rotateSecret === true) {
        patch.secret = generateSigningSecret();
    }
    const updated = await storeService.updateEndpoint(req.params.id, patch);
    if (!updated) {
        res.status(404).json({ error: 'Endpoint not found' });
        return;
    }
    res.json({ endpoint: updated });
});
endpointRoutes.delete('/:id', async (req, res) => {
    const deleted = await storeService.deleteEndpoint(req.params.id);
    if (!deleted) {
        res.status(404).json({ error: 'Endpoint not found' });
        return;
    }
    res.json({ deleted: true });
});
