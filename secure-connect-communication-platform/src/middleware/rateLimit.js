function createRateLimiter({ windowMs = 15 * 60 * 1000, limit = 30 } = {}) {
  const clients = new Map();

  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, value] of clients) {
      if (value.resetAt <= now) clients.delete(key);
    }
  }, windowMs);
  cleanup.unref();

  return (request, response, next) => {
    const key = request.ip;
    const now = Date.now();
    let client = clients.get(key);

    if (!client || client.resetAt <= now) {
      client = { count: 0, resetAt: now + windowMs };
      clients.set(key, client);
    }

    client.count += 1;
    response.set('RateLimit-Limit', String(limit));
    response.set('RateLimit-Remaining', String(Math.max(0, limit - client.count)));

    if (client.count > limit) {
      response.set('Retry-After', String(Math.ceil((client.resetAt - now) / 1000)));
      return response.status(429).json({ message: 'Too many attempts. Please try again later.' });
    }

    return next();
  };
}

module.exports = { createRateLimiter };
