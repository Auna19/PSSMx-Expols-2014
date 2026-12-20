const buckets = new Map();

export function getClientIp(request) {
  const vercelFwd = request?.headers?.get?.('x-vercel-forwarded-for');
  // On Vercel, trust ONLY Vercel's platform-injected client IP header
  if (process.env.VERCEL === '1') {
    return vercelFwd ? vercelFwd.split(',')[0].trim() : 'unknown';
  }
  if (vercelFwd) return vercelFwd.split(',')[0].trim();
  const cfIp = request?.headers?.get?.('cf-connecting-ip');
  if (cfIp) return cfIp.trim();
  const realIp = request?.headers?.get?.('x-real-ip');
  if (realIp) return realIp.trim();
  const fwd = request?.headers?.get?.('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return 'unknown';
}

/**
 * Synchronous in-memory sliding-window rate limiter keyed by IP + route key.
 * Returns { allowed: boolean, remaining: number, retryAfterSeconds: number }.
 */
export function checkRateLimit(key, { limit = 20, windowMs = 60_000 } = {}) {
  const now = Date.now();
  const cutoff = now - windowMs;
  const existing = buckets.get(key) || [];
  const active = existing.filter((ts) => ts > cutoff);

  if (active.length >= limit) {
    const oldest = active[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, active);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  active.push(now);
  buckets.set(key, active);

  // Periodic lightweight cleanup to avoid unbounded memory growth
  if (buckets.size > 2000) {
    for (const [k, list] of buckets.entries()) {
      if (list.every((ts) => ts <= cutoff)) buckets.delete(k);
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, limit - active.length),
    retryAfterSeconds: 0,
  };
}

/**
 * Distributed-ready async rate limiter.
 * Uses Upstash Redis REST API when UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN
 * are configured in production; otherwise falls back to the in-memory sliding window.
 */
export async function checkRateLimitAsync(key, { limit = 20, windowMs = 60_000 } = {}) {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!redisUrl || !redisToken) {
    return checkRateLimit(key, { limit, windowMs });
  }

  try {
    const windowSec = Math.max(1, Math.ceil(windowMs / 1000));
    const redisKey = `rl:${key}`;
    const res = await fetch(`${redisUrl.replace(/\/$/, '')}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${redisToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', redisKey],
        ['EXPIRE', redisKey, windowSec, 'NX'],
        ['TTL', redisKey],
      ]),
      cache: 'no-store',
    });

    if (!res.ok) {
      return checkRateLimit(key, { limit, windowMs });
    }

    const data = await res.json();
    const count = Number(data?.[0]?.result || 0);
    const ttl = Math.max(1, Number(data?.[2]?.result || windowSec));

    if (count > limit) {
      return { allowed: false, remaining: 0, retryAfterSeconds: ttl };
    }
    return { allowed: true, remaining: Math.max(0, limit - count), retryAfterSeconds: 0 };
  } catch {
    return checkRateLimit(key, { limit, windowMs });
  }
}

export function _resetRateLimitBuckets() {
  buckets.clear();
}
