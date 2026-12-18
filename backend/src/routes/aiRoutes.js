import { Router } from 'express';
import { z } from 'zod';
import { diagnoseFailedEvent, generateWebhookPayload } from '../services/aiService.js';
import { storeService } from '../services/storeService.js';
export const aiRoutes = Router();
aiRoutes.post('/diagnose/:eventId', async (req, res) => {
    const event = await storeService.getEventById(req.params.eventId);
    if (!event) {
        res.status(404).json({ error: 'Event not found' });
        return;
    }
    const endpoint = await storeService.getEndpointById(event.endpointId);
    const diagnosis = await diagnoseFailedEvent(event, endpoint);
    const updated = await storeService.updateEvent(event.id, { aiDiagnosis: diagnosis });
    res.json({ diagnosis, event: updated });
});
const genPayloadSchema = z.object({
    description: z.string().min(3).max(300),
});
aiRoutes.post('/generate-payload', async (req, res) => {
    const parsed = genPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: 'Please provide a short scenario description' });
        return;
    }
    const result = await generateWebhookPayload(parsed.data.description);
    res.json(result);
});
