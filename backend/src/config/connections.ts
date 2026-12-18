import mongoose from 'mongoose';
import { Redis } from 'ioredis';
import { env } from './env.js';

export interface ConnectionStatus {
  mongoMode: 'atlas' | 'memory';
  redisMode: 'redis' | 'memory';
  aiMode: 'gemini' | 'heuristic';
}

let redisClient: Redis | null = null;
let mongoConnected = false;
let redisConnected = false;

/**
 * Connects to MongoDB Atlas and Redis when URIs are configured.
 * Falls back cleanly to in-memory mode for zero-friction local demos.
 */
export async function initConnections(): Promise<ConnectionStatus> {
  if (env.mongodbUri) {
    try {
      await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 5000 });
      mongoConnected = true;
      console.log('[EventForge] Connected to MongoDB');
    } catch (err) {
      console.warn('[EventForge] MongoDB connection failed, using in-memory store:', (err as Error).message);
      mongoConnected = false;
    }
  } else {
    console.log('[EventForge] MONGODB_URI not set -> using In-Memory Store (dev mode)');
  }

  if (env.redisUrl) {
    try {
      redisClient = new Redis(env.redisUrl, {
        maxRetriesPerRequest: null, // Required by BullMQ
        enableReadyCheck: true,
        connectTimeout: 5000,
      });
      await redisClient.ping();
      redisConnected = true;
      console.log('[EventForge] Connected to Redis');
    } catch (err) {
      console.warn('[EventForge] Redis connection failed, using in-memory queue:', (err as Error).message);
      redisClient?.disconnect();
      redisClient = null;
      redisConnected = false;
    }
  } else {
    console.log('[EventForge] REDIS_URL not set -> using In-Memory Queue/State (dev mode)');
  }

  return getConnectionStatus();
}

export function getRedisClient(): Redis | null {
  return redisConnected ? redisClient : null;
}

export function isMongoReady(): boolean {
  return mongoConnected && mongoose.connection.readyState === 1;
}

export function getConnectionStatus(): ConnectionStatus {
  return {
    mongoMode: isMongoReady() ? 'atlas' : 'memory',
    redisMode: redisConnected && redisClient ? 'redis' : 'memory',
    aiMode: env.geminiApiKey ? 'gemini' : 'heuristic',
  };
}
