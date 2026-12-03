const User = require('../models/User');
const Property = require('../models/Property');
const Holding = require('../models/Holding');
const Investment = require('../models/Investment');
const Transaction = require('../models/Transaction');
const Withdrawal = require('../models/Withdrawal');
const Wallet = require('../models/Wallet');
const Settings = require('../models/Settings');
const AuditLog = require('../models/AuditLog');
const wallets = require('../services/wallet.service');
const auth = require('../services/auth.service');
const { getSettings } = require('../services/settings.service');
const { audit } = require('../services/audit.service');
const { notify, emailUsers } = require('../services/notification.service');
const { monthlySeries, total } = require('../utils/series');
const { PROPERTY_STATUS, ROLES } = require('../utils/constants');
const { ok, paginate, escapeRegex } = require('../utils/http');
const ApiError = require('../utils/ApiError');

exports.stats = async (_req, res) => {
  const countBy = async (Model, field, values) =>
    Object.fromEntries(
      await Promise.all(values.map(async (v) => [v, await Model.countDocuments({ [field]: v })]))
    );
  const [usersByRole, propertiesByStatus, holdings, purchases, fees] = await Promise.all([
    countBy(User, 'role', Object.values(ROLES)),
    countBy(Property, 'status', Object.values(PROPERTY_STATUS)),
    Holding.find({ units: { $gt: 0 } }).select('investorId invested').lean(),
    Investment.find({ source: 'PRIMARY', status: { $ne: 'REFUNDED' } }).select('originalAmount createdAt').lean(),
    Transaction.find({ type: 'FEE' }).select('amount').lean(),
  ]);
  const raisedOverTime = monthlySeries(purchases, 'originalAmount');
  const thisMonth = new Date().toISOString().slice(0, 7);

  const [pendingProperties, pendingKyc, pendingBrokers, pendingWithdrawals] = await Promise.all([
    Property.find({ status: 'PENDING_APPROVAL' }).select('title city valuation brokerId createdAt').limit(10),
    User.find({ 'kyc.status': 'PENDING' }).select('name email kyc.submittedAt').limit(10),
    User.find({ role: 'BROKER', brokerApproved: false, isActive: true }).select('name email createdAt').limit(10),
    Withdrawal.find({ status: 'PENDING' }).populate('userId', 'name email').limit(10),
  ]);

  return ok(res, {
    kpis: {
      aum: total(holdings, 'invested'),
      totalUsers: Object.values(usersByRole).reduce((a, b) => a + b, 0),
      totalInvestors: new Set(holdings.map((h) => String(h.investorId))).size,
      liveProperties: propertiesByStatus.LIVE,
      totalFundsRaised: total(purchases, 'originalAmount'),
      fundsRaisedThisMonth: raisedOverTime.find((m) => m.month === thisMonth)?.amount || 0,
      platformFeesEarned: total(fees, 'amount'),
    },
    usersByRole,
    charts: {
      fundsRaisedOverTime: raisedOverTime,
      propertiesByStatus: Object.entries(propertiesByStatus).map(([status, count]) => ({ status, count })),
    },
    queues: { pendingProperties, pendingKyc, pendingBrokers, pendingWithdrawals },
  });
};

exports.users = async (req, res) => {
  const q = req.valid.query;
  const filter = {};
  if (q.role) filter.role = q.role;
  if (q.isActive) filter.isActive = q.isActive === 'true';
  if (q.brokerApproved) filter.brokerApproved = q.brokerApproved === 'true';
  if (q.search) {
    const re = new RegExp(escapeRegex(q.search), 'i');
    filter.$or = [{ name: re }, { email: re }, { phone: re }];
  }
  return ok(res, await paginate(User, filter, { ...q, allowedSort: ['createdAt', 'name', 'email'] }));
};

exports.user = async (req, res) => {
  const user = await User.findById(req.valid.params.id);
  if (!user) throw ApiError.notFound('User not found');
  const wallet = await Wallet.findOne({ userId: user._id });
  return ok(res, { user, wallet });
};

exports.updateUser = async (req, res) => {
  const user = await User.findById(req.valid.params.id);
  if (!user) throw ApiError.notFound('User not found');
  if (String(user._id) === String(req.user._id)) {
    throw ApiError.badRequest('You cannot change your own role or status', 'SELF_UPDATE');
  }
  const changes = { ...req.valid.body };

  if (changes.role && changes.role !== user.role) {
    const inUse =
      (await Holding.countDocuments({ investorId: user._id, units: { $gt: 0 } })) ||
      (await Property.countDocuments({ brokerId: user._id })) ||
      (await Wallet.countDocuments({ userId: user._id, balance: { $gt: 0 } }));
    if (inUse) {
      throw ApiError.conflict('User has holdings, listings or money, so the role cannot change', 'ROLE_IN_USE');
    }
    changes.brokerApproved = changes.role === ROLES.BROKER && Boolean(changes.brokerApproved);
  }
  const role = changes.role || user.role;
  if (changes.brokerApproved && role !== ROLES.BROKER) {
    throw ApiError.badRequest('Only brokers can be approved as brokers', 'VALIDATION_ERROR');
  }

  const updated = await User.findByIdAndUpdate(user._id, { $set: changes }, { new: true });
  if (changes.isActive === false) await auth.revokeAll(user._id);
  if (changes.brokerApproved && !user.brokerApproved) {
    await notify([{ userId: user._id, type: 'BROKER_APPROVED', title: 'Broker account approved', body: 'You can now list properties.', link: '/broker' }]);
    emailUsers([user._id], 'Broker account approved', 'You can now list properties.');
  }
  await audit(req.user._id, 'USER_UPDATED', 'User', user._id, changes);
  return ok(res, { user: updated }, 'User updated');
};

exports.kycQueue = async (req, res) => {
  const q = req.valid.query;
  return ok(res, await paginate(User, { role: ROLES.INVESTOR, 'kyc.status': q.status }, q));
};

exports.decideKyc = async (req, res) => {
  const { action, reason } = req.valid.body;
  const status = action === 'approve' ? 'APPROVED' : 'REJECTED';
  const user = await User.findOneAndUpdate(
    { _id: req.valid.params.userId, 'kyc.status': 'PENDING' },
    { $set: { 'kyc.status': status, 'kyc.reason': action === 'reject' ? reason : '' } },
    { new: true }
  );
  if (!user) throw ApiError.conflict('No pending KYC for this user', 'NO_PENDING_KYC');
  await notify([{ userId: user._id, type: `KYC_${status}`, title: `KYC ${status.toLowerCase()}`, body: reason || 'Your KYC was approved.', link: '/investor/kyc' }]);
  emailUsers([user._id], `KYC ${status}`, reason || 'Your KYC was approved.');
  await audit(req.user._id, `KYC_${status}`, 'User', user._id, { reason });
  return ok(res, { user }, `KYC ${status.toLowerCase()}`);
};

exports.withdrawals = async (req, res) => {
  const q = req.valid.query;
  return ok(
    res,
    await paginate(Withdrawal, q.status ? { status: q.status } : {}, {
      ...q,
      populate: { path: 'userId', select: 'name email' },
    })
  );
};

exports.decideWithdrawal = async (req, res) => {
  const withdrawal = await wallets.processWithdrawal(req.user, req.valid.params.id, req.valid.body);
  return ok(res, { withdrawal }, `Withdrawal ${withdrawal.status.toLowerCase()}`);
};

exports.getSettings = async (_req, res) => ok(res, { settings: await getSettings() });

exports.updateSettings = async (req, res) => {
  await getSettings();
  const settings = await Settings.findOneAndUpdate({ key: 'global' }, { $set: req.valid.body }, { new: true });
  await audit(req.user._id, 'SETTINGS_UPDATED', 'Settings', settings._id, req.valid.body);
  return ok(res, { settings }, 'Settings saved');
};

exports.auditLogs = async (req, res) =>
  ok(res, await paginate(AuditLog, {}, { ...req.valid.query, populate: { path: 'actorId', select: 'name email' } }));
