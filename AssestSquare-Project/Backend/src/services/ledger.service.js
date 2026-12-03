// EVERY money movement goes through this file. Wallet balance and ledger row change together.
const Wallet = require('../models/Wallet');
const Transaction = require('../models/Transaction');
const ApiError = require('../utils/ApiError');

function assertAmount(amount) {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw ApiError.badRequest('Amount must be a positive integer (paise)', 'INVALID_AMOUNT');
  }
}

async function getWallet(userId, session = null) {
  return Wallet.findOneAndUpdate(
    { userId },
    { $setOnInsert: { balance: 0, available: 0, held: 0 } },
    { upsert: true, new: true, session, timestamps: false }
  );
}

const insufficient = () => ApiError.conflict('Insufficient wallet balance', 'INSUFFICIENT_BALANCE');

/**
 * Post a ledger entry and update the wallet. Must be called with a transaction session.
 * userId = null records platform revenue (no wallet).
 */
async function post({ userId, type, direction, amount, ref = {}, description, gatewayPaymentId }, session) {
  assertAmount(amount);
  let balanceAfter;

  if (userId) {
    await getWallet(userId, session);
    const delta = direction === 'CREDIT' ? amount : -amount;
    const filter = { userId };
    // Conditional update: a debit only matches if enough money is available, so never negative.
    if (direction === 'DEBIT') filter.available = { $gte: amount };
    const wallet = await Wallet.findOneAndUpdate(
      filter,
      { $inc: { balance: delta, available: delta } },
      { new: true, session }
    );
    if (!wallet) throw insufficient();
    balanceAfter = wallet.balance;
  }

  const [txn] = await Transaction.create(
    [
      {
        userId: userId || null,
        type,
        direction,
        amount,
        balanceAfter,
        refType: ref.type,
        refId: ref.id,
        description,
        gatewayPaymentId,
      },
    ],
    { session }
  );
  return txn;
}

/** Reserve money for a withdrawal request (no ledger row yet: nothing has left the wallet) */
async function hold(userId, amount, session) {
  assertAmount(amount);
  await getWallet(userId, session);
  const wallet = await Wallet.findOneAndUpdate(
    { userId, available: { $gte: amount } },
    { $inc: { available: -amount, held: amount } },
    { new: true, session }
  );
  if (!wallet) throw insufficient();
  return wallet;
}

/** Give reserved money back (withdrawal rejected) */
async function release(userId, amount, session) {
  const wallet = await Wallet.findOneAndUpdate(
    { userId, held: { $gte: amount } },
    { $inc: { held: -amount, available: amount } },
    { new: true, session }
  );
  if (!wallet) throw ApiError.conflict('Held amount mismatch', 'LEDGER_MISMATCH');
  return wallet;
}

/** Reserved money leaves the platform (withdrawal approved) */
async function settleHeld(userId, amount, ref, session) {
  const wallet = await Wallet.findOneAndUpdate(
    { userId, held: { $gte: amount } },
    { $inc: { held: -amount, balance: -amount } },
    { new: true, session }
  );
  if (!wallet) throw ApiError.conflict('Held amount mismatch', 'LEDGER_MISMATCH');
  await Transaction.create(
    [
      {
        userId,
        type: 'WITHDRAWAL',
        direction: 'DEBIT',
        amount,
        balanceAfter: wallet.balance,
        refType: ref.type,
        refId: ref.id,
        description: 'Withdrawal approved',
      },
    ],
    { session }
  );
  return wallet;
}

/** Balance recomputed purely from the ledger, for reconciliation */
async function balanceFromLedger(userId) {
  const rows = await Transaction.find({ userId }).select('amount direction').lean();
  return rows.reduce((sum, t) => sum + (t.direction === 'CREDIT' ? t.amount : -t.amount), 0);
}

module.exports = { getWallet, post, hold, release, settleHeld, balanceFromLedger };
