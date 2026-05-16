// Simple in-memory rate limiter for serverless environment
// Note: In a real distributed serverless environment, this should use Redis (e.g., Upstash).
// But for this project scope, a basic in-memory map will handle immediate bursts.

const cache = new Map<string, { count: number; resetAt: number }>()

export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now()
  const entry = cache.get(key)

  if (!entry || now > entry.resetAt) {
    const newEntry = {
      count: 1,
      resetAt: now + windowMs,
    }
    cache.set(key, newEntry)
    return {
      success: true,
      limit,
      remaining: limit - 1,
      reset: newEntry.resetAt,
    }
  }

  if (entry.count >= limit) {
    return {
      success: false,
      limit,
      remaining: 0,
      reset: entry.resetAt,
    }
  }

  entry.count++
  return {
    success: true,
    limit,
    remaining: limit - entry.count,
    reset: entry.resetAt,
  }
}

// Cleanup task (optional for small memory usage)
if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    const now = Date.now()
    for (const [key, entry] of cache.entries()) {
      if (now > entry.resetAt) {
        cache.delete(key)
      }
    }
  }, 60000) // Every minute
}
