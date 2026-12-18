// EventForge API entrypoint — JavaScript source, runs directly with Node.js.
import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { getConnectionStatus, initConnections } from './config/connections.js';
import { endpointRoutes } from './routes/endpointRoutes.js';
import { eventRoutes } from './routes/eventRoutes.js';
import { aiRoutes } from './routes/aiRoutes.js';
import { simulatorRoutes } from './routes/simulatorRoutes.js';
import { shutdownQueueWorker, startQueueWorker } from './services/queueService.js';
import { storeService } from './services/storeService.js';
import { generateSigningSecret } from './services/cryptoService.js';
const app = express();
// Allow the configured origin, any Vercel preview/production domain, and local dev.
app.use(cors({
    origin: (origin, callback) => {
        if (!origin ||
            origin === env.clientOrigin ||
            origin === 'http://localhost:5173' ||
            /^https:\/\/([a-z0-9-]+\.)*vercel\.app$/.test(origin)) {
            callback(null, true);
            return;
        }
        callback(new Error('Not allowed by CORS'));
    },
}));
app.use(express.json({ limit: '1mb' }));
app.get('/api/health', (_req, res) => {
    res.json({
        service: 'EventForge',
        status: 'ok',
        connections: getConnectionStatus(),
    });
});
app.use('/api/endpoints', endpointRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/simulator', simulatorRoutes);
async function seedDefaultDemoEndpoint() {
    const existing = await storeService.listEndpoints();
    if (existing.length > 0)
        return;
    await storeService.createEndpoint({
        workspace: 'demo',
        name: 'Chaos Demo Mock Receiver',
        targetUrl: `http://localhost:${env.port}/api/simulator/mock-receiver`,
        secret: generateSigningSecret(),
        rateLimitPerSec: 8,
        maxRetries: 3,
    });
    console.log('[EventForge] Seeded default Chaos Demo endpoint');
}
async function bootstrap() {
    await initConnections();
    startQueueWorker();
    await seedDefaultDemoEndpoint();
    const server = app.listen(env.port, () => {
        console.log(`[EventForge] API running at http://localhost:${env.port}`);
    });
    const gracefulShutdown = async () => {
        console.log('[EventForge] Shutting down gracefully...');
        await shutdownQueueWorker();
        server.close(() => process.exit(0));
    };
    process.on('SIGINT', gracefulShutdown);
    process.on('SIGTERM', gracefulShutdown);
}
void bootstrap();
