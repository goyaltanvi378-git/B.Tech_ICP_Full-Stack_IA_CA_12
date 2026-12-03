const User = require('../models/User');
const auth = require('../services/auth.service');
const env = require('../config/env');
const { ok, created } = require('../utils/http');

const COOKIE = 'refreshToken';
const cookieOptions = () => ({
  httpOnly: true,
  secure: env.isProd || env.cookieSameSite === 'none',
  sameSite: env.cookieSameSite,
  path: '/api/v1/auth',
});

function readCookie(req) {
  const pair = (req.headers.cookie || '')
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${COOKIE}=`));
  return pair ? decodeURIComponent(pair.slice(COOKIE.length + 1)) : null;
}

function sendSession(res, { user, accessToken, refreshToken }, message, status = 200) {
  res.cookie(COOKIE, refreshToken, { ...cookieOptions(), maxAge: env.refreshDays * 86400000 });
  return ok(res, { accessToken, user }, message, status);
}

exports.register = async (req, res) =>
  sendSession(res, await auth.register(req.valid.body), 'Account created', 201);

exports.login = async (req, res) => sendSession(res, await auth.login(req.valid.body), 'Logged in');

exports.refresh = async (req, res) => sendSession(res, await auth.refresh(readCookie(req)));

exports.logout = async (req, res) => {
  await auth.logout(readCookie(req));
  res.clearCookie(COOKIE, cookieOptions());
  return ok(res, null, 'Logged out');
};

exports.me = async (req, res) => ok(res, { user: req.user });

exports.updateMe = async (req, res) => {
  const user = await User.findByIdAndUpdate(req.user._id, { $set: req.valid.body }, { new: true });
  return ok(res, { user }, 'Profile updated');
};

exports.changePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.valid.body;
  const next = await auth.changePassword(req.user._id, currentPassword, newPassword);
  return sendSession(res, next, 'Password changed');
};

exports.forgotPassword = async (req, res) => {
  await auth.forgotPassword(req.valid.body.email);
  return created(res, null, 'If that email is registered, a reset link has been sent');
};

exports.resetPassword = async (req, res) => {
  await auth.resetPassword(req.valid.params.token, req.valid.body.password);
  return ok(res, null, 'Password updated, please log in');
};
