const rateLimit = require('express-rate-limit');
const env = require('../config/env');

/** Remove keys like "$gt" or "a.b" to block NoSQL operator injection */
function clean(value) {
  if (!value || typeof value !== 'object') return;
  for (const key of Object.keys(value)) {
    if (key.startsWith('$') || key.includes('.')) delete value[key];
    else clean(value[key]);
  }
}

const sanitize = (req, _res, next) => {
  clean(req.body);
  clean(req.query);
  next();
};

const limiter = () =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: env.rateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) =>
      res.status(429).json({
        success: false,
        error: { code: 'TOO_MANY_REQUESTS', message: 'Too many requests, please try again later' },
      }),
  });

module.exports = { sanitize, authLimiter: limiter(), investLimiter: limiter() };
