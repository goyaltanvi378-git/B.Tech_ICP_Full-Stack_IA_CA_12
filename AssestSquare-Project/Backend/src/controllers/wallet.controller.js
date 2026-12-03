const Transaction = require('../models/Transaction');
const Withdrawal = require('../models/Withdrawal');
const TopupOrder = require('../models/TopupOrder');
const ledger = require('../services/ledger.service');
const service = require('../services/wallet.service');
const payment = require('../services/payment.service');
const env = require('../config/env');
const { ok, created, paginate } = require('../utils/http');
const ApiError = require('../utils/ApiError');

exports.wallet = async (req, res) => {
  const wallet = await ledger.getWallet(req.user._id);
  return ok(res, {
    balance: wallet.balance,
    available: wallet.available,
    held: wallet.held,
    ledgerBalance: await ledger.balanceFromLedger(req.user._id),
    currency: 'INR',
    unit: 'paise',
    paymentMode: env.paymentMode,
  });
};

exports.createOrder = async (req, res) =>
  created(res, await service.createTopupOrder(req.user, req.valid.body.amount));

/** MOCK gateway only: stands in for the Razorpay checkout popup */
exports.mockPay = async (req, res) => {
  if (env.paymentMode !== 'mock') throw ApiError.notFound('Mock gateway is disabled');
  const { orderId } = req.valid.body;
  const order = await TopupOrder.findOne({ orderId, userId: req.user._id, status: 'CREATED' });
  if (!order) throw ApiError.notFound('Open order not found');
  const paymentId = `pay_mock_${order.orderId.slice(-20)}`;
  return ok(res, { orderId, paymentId, signature: payment.sign(orderId, paymentId) }, 'MOCK payment, no real money');
};

exports.verify = async (req, res) => ok(res, await service.verifyTopup(req.user, req.valid.body), 'Money added');

exports.withdraw = async (req, res) =>
  created(res, { withdrawal: await service.requestWithdrawal(req.user, req.valid.body) }, 'Request submitted');

exports.myWithdrawals = async (req, res) =>
  ok(res, await paginate(Withdrawal, { userId: req.user._id }, req.valid.query));

/** Own ledger; admin sees everything. Filters: type, from, to (and userId for admin) */
exports.transactions = async (req, res) => {
  const q = req.valid.query;
  const filter = {};
  if (req.user.role !== 'ADMIN') filter.userId = req.user._id;
  else if (q.userId) filter.userId = q.userId;
  if (q.type) filter.type = q.type;
  if (q.from || q.to) {
    filter.createdAt = {};
    if (q.from) filter.createdAt.$gte = q.from;
    // A date without a time means "include that whole day"
    if (q.to) filter.createdAt.$lte = q.to.getTime() % 86400000 === 0 ? new Date(q.to.getTime() + 86399999) : q.to;
  }
  return ok(res, await paginate(Transaction, filter, { ...q, allowedSort: ['createdAt', 'amount'] }));
};
