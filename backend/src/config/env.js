import dotenv from 'dotenv';
dotenv.config();
export const env = {
    port: Number(process.env.PORT || 5000),
    mongodbUri: (process.env.MONGODB_URI || '').trim(),
    redisUrl: (process.env.REDIS_URL || '').trim(),
    geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
    clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
};
