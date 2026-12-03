const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const ledger = require('./ledger.service');
const { sendMail, mailEnabled } = require('./mail.service');
const { notifyAdmins } = require('./notification.service');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
const randomToken = () => crypto.randomBytes(32).toString('hex');
const hashPassword = (password) => bcrypt.hash(password, 10);

const signAccessToken = (user) =>
  jwt.sign({ sub: String(user._id), role: user.role, tv: user.tokenVersion }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });

async function issueRefreshToken(userId) {
  const token = randomToken();
  await RefreshToken.create({
    userId,
    tokenHash: sha256(token),
    expiresAt: new Date(Date.now() + env.refreshDays * 86400000),
  });
  return token;
}

const session = async (user) => ({
  user,
  accessToken: signAccessToken(user),
  refreshToken: await issueRefreshToken(user._id),
});

async function register({ name, email, phone, password, role }) {
  if (await User.findOne({ email })) throw ApiError.conflict('Email is already registered', 'EMAIL_TAKEN');
  const user = await User.create({ name, email, phone, role, passwordHash: await hashPassword(password) });
  if (role !== 'ADMIN') await ledger.getWallet(user._id);
  if (role === 'BROKER') {
    await notifyAdmins({
      type: 'BROKER_PENDING',
      title: 'Broker awaiting approval',
      body: name,
      link: '/admin/users',
    });
  }
  return session(user);
}

async function login({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw ApiError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }
  if (!user.isActive) throw ApiError.unauthorized('This account is deactivated', 'ACCOUNT_DEACTIVATED');
  return session(user);
}

const revokeAll = (userId) =>
  RefreshToken.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } });

/** Rotation: every refresh token works once. Reuse of an old one revokes all sessions. */
async function refresh(token) {
  const invalid = () => ApiError.unauthorized('Invalid refresh token', 'INVALID_REFRESH_TOKEN');
  if (!token) throw invalid();
  const tokenHash = sha256(token);
  const record = await RefreshToken.findOneAndUpdate(
    { tokenHash, revokedAt: null, expiresAt: { $gt: new Date() } },
    { $set: { revokedAt: new Date() } }
  );
  if (!record) {
    const reused = await RefreshToken.findOne({ tokenHash });
    if (reused?.revokedAt) await revokeAll(reused.userId);
    throw invalid();
  }
  const user = await User.findById(record.userId);
  if (!user || !user.isActive) throw invalid();
  return session(user);
}

async function logout(token) {
  if (!token) return;
  await RefreshToken.updateOne({ tokenHash: sha256(token) }, { $set: { revokedAt: new Date() } });
}

async function forgotPassword(email) {
  const user = await User.findOne({ email, isActive: true });
  if (!user) return; // do not reveal whether the email exists
  const token = randomToken();
  await User.updateOne(
    { _id: user._id },
    { $set: { resetTokenHash: sha256(token), resetTokenExpires: new Date(Date.now() + 30 * 60000) } }
  );
  const link = `${env.clientUrls[0]}/reset/${token}`;
  if (mailEnabled) await sendMail(email, 'Reset your password', `Reset link (valid 30 minutes): ${link}`);
  else if (!env.isProd) console.log(`[DEV] Password reset link for ${email}: ${link}`);
}

async function setPassword(user, password) {
  await User.updateOne(
    { _id: user._id },
    {
      $set: { passwordHash: await hashPassword(password) },
      $unset: { resetTokenHash: 1, resetTokenExpires: 1 },
      $inc: { tokenVersion: 1 },
    }
  );
  await revokeAll(user._id);
}

async function resetPassword(token, password) {
  const user = await User.findOne({ resetTokenHash: sha256(token), resetTokenExpires: { $gt: new Date() } });
  if (!user) throw ApiError.badRequest('Reset link is invalid or expired', 'INVALID_RESET_TOKEN');
  await setPassword(user, password);
}

async function changePassword(userId, currentPassword, newPassword) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw ApiError.badRequest('Current password is incorrect', 'WRONG_PASSWORD');
  }
  await setPassword(user, newPassword);
  return session(await User.findById(userId));
}

module.exports = {
  hashPassword,
  register,
  login,
  refresh,
  logout,
  forgotPassword,
  resetPassword,
  changePassword,
  revokeAll,
};
