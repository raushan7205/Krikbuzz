import crypto from 'node:crypto';
import { Redis } from 'ioredis';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

export const INSTANCE_ID = crypto.randomUUID();

type MatchEventEnvelope = {
  originInstanceId: string;
  matchId: string;
  event: Record<string, unknown>;
};

let pubClient: Redis | null = null;
let subClient: Redis | null = null;
const memoryRateWindows = new Map<string, number[]>();

export async function initRedis(): Promise<void> {
  if (!env.redisUrl) {
    logger.info('REDIS_URL not configured; using single-instance in-memory pub/sub and rate limiting');
    return;
  }

  try {
    pubClient = new Redis(env.redisUrl, {
      maxRetriesPerRequest: 2,
      lazyConnect: true,
    });
    subClient = new Redis(env.redisUrl, {
      maxRetriesPerRequest: 2,
      lazyConnect: true,
    });

    pubClient.on('error', (err) => logger.warn('Redis pub error', { error: err.message }));
    subClient.on('error', (err) => logger.warn('Redis sub error', { error: err.message }));

    await Promise.all([pubClient.connect(), subClient.connect()]);
    logger.info('Connected to Redis for Pub/Sub, rate limiting, and leader election');
  } catch (err) {
    logger.warn('Failed to connect to Redis; falling back to local mode', {
      error: err instanceof Error ? err.message : String(err),
    });
    pubClient = null;
    subClient = null;
  }
}

export function isRedisConnected(): boolean {
  return Boolean(pubClient && pubClient.status === 'ready');
}

export async function publishMatchBroadcast(
  matchId: string,
  event: Record<string, unknown>
): Promise<void> {
  if (!pubClient || pubClient.status !== 'ready') return;
  const envelope: MatchEventEnvelope = {
    originInstanceId: INSTANCE_ID,
    matchId,
    event,
  };
  try {
    await pubClient.publish(`krikbuzz:match:${matchId}`, JSON.stringify(envelope));
  } catch (err) {
    logger.warn('Redis publish failed', {
      matchId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function subscribeMatchBroadcasts(
  onRemoteEvent: (matchId: string, event: Record<string, unknown>) => void
): Promise<void> {
  if (!subClient || subClient.status !== 'ready') return;

  await subClient.psubscribe('krikbuzz:match:*');
  subClient.on('pmessage', (_pattern, _channel, message) => {
    try {
      const parsed = JSON.parse(message) as MatchEventEnvelope;
      if (parsed.originInstanceId === INSTANCE_ID) return;
      onRemoteEvent(parsed.matchId, parsed.event);
    } catch (err) {
      logger.warn('Failed to parse Redis pub/sub message', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });
}

export async function checkSlidingWindowRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): Promise<{ allowed: boolean; remaining: number; retryAfterMs: number }> {
  const now = Date.now();

  if (pubClient && pubClient.status === 'ready') {
    const redisKey = `krikbuzz:ratelimit:${key}`;
    const windowStart = now - windowMs;
    const member = `${now}-${crypto.randomUUID()}`;

    const pipeline = pubClient.pipeline();
    pipeline.zremrangebyscore(redisKey, 0, windowStart);
    pipeline.zcard(redisKey);
    const results = await pipeline.exec();
    const count = Number(results?.[1]?.[1] ?? 0);

    if (count >= maxRequests) {
      const oldest = await pubClient.zrange(redisKey, 0, 0, 'WITHSCORES');
      const oldestTs = oldest.length >= 2 ? Number(oldest[1]) : now;
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: Math.max(0, windowMs - (now - oldestTs)),
      };
    }

    await pubClient
      .pipeline()
      .zadd(redisKey, now, member)
      .pexpire(redisKey, windowMs)
      .exec();

    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - count - 1),
      retryAfterMs: 0,
    };
  }

  // Single-instance sliding window fallback
  const cutoff = now - windowMs;
  const timestamps = (memoryRateWindows.get(key) ?? []).filter((ts) => ts > cutoff);

  if (timestamps.length >= maxRequests) {
    memoryRateWindows.set(key, timestamps);
    const oldestTs = timestamps[0] ?? now;
    return {
      allowed: false,
      remaining: 0,
      retryAfterMs: Math.max(0, windowMs - (now - oldestTs)),
    };
  }

  timestamps.push(now);
  memoryRateWindows.set(key, timestamps);
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - timestamps.length),
    retryAfterMs: 0,
  };
}

export function clearMemoryRateLimits(): void {
  memoryRateWindows.clear();
}

export async function tryAcquireSimulatorLeader(ttlMs = 8000): Promise<boolean> {
  if (!pubClient || pubClient.status !== 'ready') {
    return true;
  }

  const key = 'krikbuzz:simulator:leader';
  try {
    const acquired = await pubClient.set(key, INSTANCE_ID, 'PX', ttlMs, 'NX');
    if (acquired === 'OK') return true;

    const currentLeader = await pubClient.get(key);
    if (currentLeader === INSTANCE_ID) {
      await pubClient.pexpire(key, ttlMs);
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

export async function closeRedis(): Promise<void> {
  await Promise.allSettled([
    pubClient ? pubClient.quit() : Promise.resolve(),
    subClient ? subClient.quit() : Promise.resolve(),
  ]);
  pubClient = null;
  subClient = null;
}
