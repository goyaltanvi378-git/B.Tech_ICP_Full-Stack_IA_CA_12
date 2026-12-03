require('dotenv').config();

const num = (value, fallback) => (value === undefined || value === '' ? fallback : Number(value));
const e = process.env;
const isProd = e.NODE_ENV === 'production';

for (const key of ['MONGO_URI', 'JWT_SECRET']) {
  if (!e[key]) throw new Error(`Missing env variable ${key}. Copy .env.example to .env and fill it.`);
}

const paymentMode = e.PAYMENT_MODE || 'mock';
if (paymentMode === 'razorpay' && !(e.RAZORPAY_KEY_ID && e.RAZORPAY_KEY_SECRET)) {
  throw new Error('PAYMENT_MODE=razorpay needs RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET');
}
if (paymentMode === 'razorpay' && !e.RAZORPAY_KEY_ID.startsWith('rzp_test_')) {
  throw new Error('Only Razorpay TEST keys are allowed in this academic project');
}

module.exports = {
  isProd,
  port: num(e.PORT, 5000),
  mongoUri: e.MONGO_URI,
  jwtSecret: e.JWT_SECRET,
  jwtExpiresIn: e.JWT_EXPIRES_IN || '1d',
  refreshDays: num(e.REFRESH_TOKEN_DAYS, 7),
  cookieSameSite: e.COOKIE_SAMESITE || 'lax',
  clientUrls: (e.CLIENT_URL || 'http://localhost:5173').split(',').map((u) => u.trim().replace(/\/$/, '')),
  serverUrl: (e.SERVER_URL || `http://localhost:${num(e.PORT, 5000)}`).replace(/\/$/, ''),
  trustProxy: num(e.TRUST_PROXY, 0),
  rateLimitMax: num(e.RATE_LIMIT_MAX, 100),
  cloudinary: {
    cloudName: e.CLOUDINARY_CLOUD_NAME,
    apiKey: e.CLOUDINARY_API_KEY,
    apiSecret: e.CLOUDINARY_API_SECRET,
  },
  paymentMode,
  razorpay: { keyId: e.RAZORPAY_KEY_ID, keySecret: e.RAZORPAY_KEY_SECRET },
  smtp: { host: e.SMTP_HOST, port: num(e.SMTP_PORT, 587), user: e.SMTP_USER, pass: e.SMTP_PASS },
  mailFrom: e.MAIL_FROM || 'no-reply@fractional.local',
  defaults: {
    platformFeePct: num(e.PLATFORM_FEE_PCT, 2),
    brokerCommissionPct: num(e.BROKER_COMMISSION_PCT, 1),
    maxOwnershipPct: num(e.MAX_OWNERSHIP_PCT, 49),
  },
};
