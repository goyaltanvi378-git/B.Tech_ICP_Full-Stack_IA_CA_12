const jwt = require('jsonwebtoken');
const User = require('../models/User');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { asyncHandler } = require('../utils/http');

async function userFromRequest(req) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) throw ApiError.unauthorized();
  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    throw ApiError.unauthorized('Invalid or expired token', 'INVALID_TOKEN');
  }
  // Re-read the user on every request so deactivation and role changes apply immediately
  const user = await User.findById(payload.sub);
  if (!user || !user.isActive || user.tokenVersion !== payload.tv) {
    throw ApiError.unauthorized('Session is no longer valid', 'SESSION_INVALID');
  }
  return user;
}

const authenticate = asyncHandler(async (req, _res, next) => {
  req.user = await userFromRequest(req);
  next();
});

/** For public routes that show more to the owner / admin */
const optionalAuth = asyncHandler(async (req, _res, next) => {
  if (req.headers.authorization) {
    try {
      req.user = await userFromRequest(req);
    } catch {
      req.user = null;
    }
  }
  next();
});

const requireRole = (...roles) => (req, _res, next) =>
  next(roles.includes(req.user.role) ? undefined : ApiError.forbidden());

const requireApprovedBroker = (req, _res, next) => {
  if (req.user.role === 'BROKER' && !req.user.brokerApproved) {
    return next(ApiError.forbidden('Your broker account is awaiting admin approval', 'BROKER_NOT_APPROVED'));
  }
  next();
};

module.exports = { authenticate, optionalAuth, requireRole, requireApprovedBroker };
