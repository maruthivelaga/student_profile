import Redis from 'ioredis';

// In-Memory Fallback Map in case Redis is offline/unreachable
interface MemoryCacheEntry {
  data: any;
  expiresAt: number;
}
const memoryCache = new Map<string, MemoryCacheEntry>();

let redisClient: Redis | null = null;
let isRedisReady = false;
let loggedWarning = false;

const redisUrl = process.env.REDIS_URL ||
  (process.env.REDIS_HOST ? `redis://${process.env.REDIS_HOST}:${process.env.REDIS_PORT || 6379}` : 'redis://127.0.0.1:6379');

try {
  if (process.env.REDIS_DISABLED === 'true') throw new Error('Cache disabled by configuration');
  redisClient = new Redis(redisUrl, {
    maxRetriesPerRequest: 1,
    retryStrategy(times) {
      if (times > 3) {
        if (!loggedWarning) {
          console.warn('⚠️ [Redis] Unable to reach Redis server. Falling back to in-memory caching.');
          loggedWarning = true;
        }
        return null; // Stop retrying immediately to prevent blocking
      }
      return Math.min(times * 100, 2000);
    },
    lazyConnect: true,
    connectTimeout: 2000,
  });

  redisClient.on('connect', () => {
    isRedisReady = true;
    loggedWarning = false;
    console.log('✅ [Redis] Connected successfully to Redis Cache.');
  });

  redisClient.on('ready', () => {
    isRedisReady = true;
  });

  redisClient.on('error', (err) => {
    isRedisReady = false;
    if (!loggedWarning) {
      console.warn('⚠️ [Redis] Cache error / offline:', err.message, '- Using in-memory fallback.');
      loggedWarning = true;
    }
  });

  redisClient.on('close', () => {
    isRedisReady = false;
  });

  // Attempt initial async connection without throwing unhandled exceptions
  redisClient.connect().catch(() => {
    isRedisReady = false;
  });
} catch (err: any) {
  isRedisReady = false;
  console.warn('⚠️ [Redis] Initialization failed, using in-memory cache fallback:', err.message);
}

/**
 * Retrieve cached JSON data by key
 */
export async function redisGet<T = any>(key: string): Promise<T | null> {
  try {
    if (isRedisReady && redisClient) {
      const val = await redisClient.get(key);
      if (val !== null) {
        return JSON.parse(val) as T;
      }
    }
  } catch (err) {
    // Silently fall back to memory
  }

  // Memory fallback check
  const mem = memoryCache.get(key);
  if (mem) {
    if (Date.now() > mem.expiresAt) {
      memoryCache.delete(key);
      return null;
    }
    return mem.data as T;
  }
  return null;
}

/**
 * Store data in cache with TTL (in seconds)
 */
export async function redisSet(key: string, data: any, ttlSeconds: number = 300): Promise<void> {
  try {
    if (isRedisReady && redisClient) {
      await redisClient.set(key, JSON.stringify(data), 'EX', ttlSeconds);
    }
  } catch (err) {
    // Ignore Redis errors and save to memory
  }

  // Always save to memory as hot replica
  memoryCache.set(key, {
    data,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
}

/**
 * Delete a specific key from cache
 */
export async function redisDel(key: string): Promise<void> {
  try {
    if (isRedisReady && redisClient) {
      await redisClient.del(key);
    }
  } catch (err) {
    // Ignore
  }
  memoryCache.delete(key);
}

/**
 * Invalidate cache keys matching a pattern (e.g. 'inst:*', 'kpi:*')
 */
export async function redisInvalidatePattern(pattern: string): Promise<void> {
  try {
    if (isRedisReady && redisClient) {
      const keys = await redisClient.keys(pattern);
      if (keys.length > 0) {
        await redisClient.del(...keys);
      }
    }
  } catch (err) {
    // Ignore
  }

  // Clean memory cache keys matching pattern (simple wildcard)
  const regex = new RegExp(`^${pattern.replace(/\*/g, '.*')}$`);
  for (const key of memoryCache.keys()) {
    if (regex.test(key)) {
      memoryCache.delete(key);
    }
  }
}

/**
 * Global cache buster: call this whenever ANY student, score, academic, attendance,
 * achievement, project, certification, or faculty verification changes.
 */
export async function bustAllAnalyticsCache(): Promise<void> {
  await Promise.all([
    redisInvalidatePattern('inst:*'),
    redisInvalidatePattern('hod:*'),
    redisInvalidatePattern('kpi:*'),
    redisInvalidatePattern('aspects:*'),
    redisInvalidatePattern('insights:*'),
    redisInvalidatePattern('drilldown:*'),
    redisInvalidatePattern('scores:*'),
    redisInvalidatePattern('student:*'),
  ]);
}
