const TopupOrder = require('../models/TopupOrder');
const Withdrawal = require('../models/Withdrawal');
const ledger = require('./ledger.service');
const payment = require('./payment.service');
const { notify, notifyAdmins } = require('./notification.service');
const { audit } = require('./audit.service');
const { withTransaction } = require('../utils/transaction');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

async function createTopupOrder(user, amount) {
  const orderId = await payment.createGatewayOrder(amount);
  await TopupOrder.create({ userId: user._id, orderId, amount, mode: env.paymentMode });
  return {
    orderId,
    amount,
    currency: 'INR',
    mode: env.paymentMode,
    keyId: env.paymentMode === 'razorpay' ? env.razorpay.keyId : null,
  };
}

/** Verify the gateway signature, then credit the wallet exactly once */
async function verifyTopup(user, { orderId, paymentId, signature }) {
  if (!payment.verifySignature(orderId, paymentId, signature)) {
    throw ApiError.badRequest('Payment signature verification failed', 'INVALID_SIGNATURE');
  }
  const used = () => ApiError.conflict('This payment was already processed', 'DUPLICATE_PAYMENT');
  try {
    return await withTransaction(async (session) => {
      const order = await TopupOrder.findOneAndUpdate(
        { orderId, userId: user._id, status: 'CREATED' },
        { $set: { status: 'PAID', paymentId } },
        { new: true, session }
      );
      if (!order) {
        const exists = await TopupOrder.findOne({ orderId, userId: user._id });
        if (!exists) throw ApiError.notFound('Order not found');
        throw used();
      }
      const transaction = await ledger.post(
        {
          userId: user._id,
          type: 'TOPUP',
          direction: 'CREDIT',
          amount: order.amount, // from our own record, not from the client
          ref: { type: 'TopupOrder', id: order._id },
          description: order.mode === 'mock' ? 'Wallet top-up (MOCK gateway)' : 'Wallet top-up (Razorpay test)',
          gatewayPaymentId: paymentId,
        },
        session
      );
      const wallet = await ledger.getWallet(user._id, session);
      return { wallet, transaction };
    });
  } catch (err) {
    if (err.code === 11000) throw used();
    throw err;
  }
}

async function requestWithdrawal(user, { amount, bankDetails }) {
  const withdrawal = await withTransaction(async (session) => {
    await ledger.hold(user._id, amount, session);
    const [doc] = await Withdrawal.create([{ userId: user._id, amount, bankDetails }], { session });
    return doc;
  });
  await notifyAdmins({
    type: 'WITHDRAWAL_REQUEST',
    title: 'New withdrawal request',
    body: `${user.name} requested a withdrawal.`,
    link: '/admin/withdrawals',
  });
  return withdrawal;
}

async function processWithdrawal(admin, id, { action, reason }) {
  return withTransaction(async (session) => {
    const status = action === 'approve' ? 'APPROVED' : 'REJECTED';
    const doc = await Withdrawal.findOneAndUpdate(
      { _id: id, status: 'PENDING' },
      { $set: { status, reason, processedBy: admin._id, processedAt: new Date() } },
      { new: true, session }
    );
    if (!doc) {
      if (!(await Withdrawal.findById(id))) throw ApiError.notFound('Withdrawal not found');
      throw ApiError.conflict('Withdrawal was already processed', 'ALREADY_PROCESSED');
    }
    if (status === 'APPROVED') {
      await ledger.settleHeld(doc.userId, doc.amount, { type: 'Withdrawal', id: doc._id }, session);
    } else {
      await ledger.release(doc.userId, doc.amount, session);
    }
    await notify(
      [
        {
          userId: doc.userId,
          type: `WITHDRAWAL_${status}`,
          title: `Withdrawal ${status.toLowerCase()}`,
          body: reason || `Your withdrawal request was ${status.toLowerCase()}.`,
          link: '/investor/wallet',
        },
      ],
      session
    );
    await audit(admin._id, `WITHDRAWAL_${status}`, 'Withdrawal', doc._id, { reason }, session);
    return doc;
  });
}

module.exports = { createTopupOrder, verifyTopup, requestWithdrawal, processWithdrawal };
