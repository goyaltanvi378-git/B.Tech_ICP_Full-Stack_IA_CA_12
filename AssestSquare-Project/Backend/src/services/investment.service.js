const Property = require('../models/Property');
const Investment = require('../models/Investment');
const Holding = require('../models/Holding');
const ledger = require('./ledger.service');
const { getSettings } = require('./settings.service');
const { notify, emailUsers } = require('./notification.service');
const { withTransaction } = require('../utils/transaction');
const ApiError = require('../utils/ApiError');
const { pct, percentOf, mulDivFloor, projectedValue } = require('../utils/money');

/** Max units one investor may own: the stricter of the admin % cap and the property cap */
function maxUnitsFor(property, settings) {
  const byPct = mulDivFloor(property.totalUnits, Math.round(settings.maxOwnershipPct * 100), 10000);
  return property.maxUnitsPerInvestor ? Math.min(byPct, property.maxUnitsPerInvestor) : byPct;
}

const unitsError = (remaining) =>
  ApiError.conflict(`Only ${remaining} units remain`, 'INSUFFICIENT_UNITS', [{ remainingUnits: remaining }]);

function checkRules(property, units, alreadyOwned, settings) {
  // Sold out (someone else got the last units first) still reports the remaining units
  if (property.status === 'FUNDED') throw unitsError(0);
  if (property.status !== 'LIVE') {
    throw ApiError.conflict('This property is not open for investment', 'PROPERTY_NOT_LIVE');
  }
  const remaining = property.totalUnits - property.unitsSold;
  if (units > remaining) throw unitsError(remaining);
  // minUnits is waived only when buying ALL the remaining units, otherwise funding could get stuck
  if (units < property.minUnits && units !== remaining) {
    throw ApiError.badRequest(`Minimum investment is ${property.minUnits} units`, 'BELOW_MINIMUM');
  }
  const cap = maxUnitsFor(property, settings);
  if (alreadyOwned + units > cap) {
    throw ApiError.conflict(
      `You can own at most ${cap} units of this property (you own ${alreadyOwned})`,
      'MAX_OWNERSHIP_EXCEEDED'
    );
  }
}

/** Summary shown before the investor confirms. No writes. */
async function preview(user, propertyId, units) {
  const property = await Property.findById(propertyId);
  if (!property) throw ApiError.notFound('Property not found');
  const settings = await getSettings();
  const holding = await Holding.findOne({ investorId: user._id, propertyId });
  const wallet = await ledger.getWallet(user._id);
  const amount = units * property.unitPrice;

  let blocker = null;
  try {
    checkRules(property, units, holding?.units || 0, settings);
  } catch (err) {
    blocker = { code: err.code, message: err.message };
  }
  if (!blocker && user.kyc.status !== 'APPROVED') {
    blocker = { code: 'KYC_REQUIRED', message: 'Your KYC must be approved before investing' };
  }
  if (!blocker && wallet.available < amount) {
    blocker = { code: 'INSUFFICIENT_BALANCE', message: 'Insufficient wallet balance' };
  }

  const years = (property.holdingPeriodMonths || 12) / 12;
  return {
    units,
    unitPrice: property.unitPrice,
    amount,
    ownershipPct: pct(units, property.totalUnits),
    projectedValue: projectedValue(amount, property.expectedAppreciationPct || 0, years),
    projectionYears: years,
    walletBalance: wallet.available,
    shortfall: Math.max(amount - wallet.available, 0),
    remainingUnits: property.totalUnits - property.unitsSold,
    maxUnitsPerInvestor: maxUnitsFor(property, settings),
    canInvest: !blocker,
    blocker,
  };
}

async function replayResult(user, existing, propertyId, units) {
  if (String(existing.propertyId) !== String(propertyId) || existing.originalUnits !== units) {
    throw ApiError.conflict('Idempotency-Key was already used for a different request', 'IDEMPOTENCY_MISMATCH');
  }
  const property = await Property.findById(existing.propertyId);
  const wallet = await ledger.getWallet(user._id);
  return buildResult(existing, property, wallet.available, true);
}

function buildResult(investment, property, walletBalance, replayed = false) {
  return {
    replayed,
    investment: {
      ...investment.toObject(),
      ownershipPct: pct(investment.originalUnits, property.totalUnits),
    },
    property: {
      _id: property._id,
      title: property.title,
      unitsSold: property.unitsSold,
      fundingPct: pct(property.unitsSold, property.totalUnits),
      status: property.status,
    },
    walletBalance,
  };
}

/**
 * Invest atomically: reserve units, debit wallet, create investment, update holding and,
 * if fully sold, mark FUNDED and pay broker commission. All or nothing.
 */
async function invest(user, { propertyId, units }, idempotencyKey) {
  if (user.kyc.status !== 'APPROVED') {
    throw ApiError.forbidden('Your KYC must be approved before investing', 'KYC_REQUIRED');
  }
  if (idempotencyKey) {
    const existing = await Investment.findOne({ investorId: user._id, idempotencyKey });
    if (existing) return replayResult(user, existing, propertyId, units);
  }

  let fundedProperty = null;
  try {
    const result = await withTransaction(async (session) => {
      fundedProperty = null;
      const current = await Property.findById(propertyId).session(session);
      if (!current) throw ApiError.notFound('Property not found');
      const settings = await getSettings(session);
      const holding = await Holding.findOne({ investorId: user._id, propertyId }).session(session);
      checkRules(current, units, holding?.units || 0, settings);

      // Atomic over-funding guard: only matches if enough units are still unsold
      let property = await Property.findOneAndUpdate(
        { _id: propertyId, status: 'LIVE', unitsSold: { $lte: current.totalUnits - units } },
        { $inc: { unitsSold: units } },
        { new: true, session }
      );
      if (!property) {
        const fresh = await Property.findById(propertyId);
        throw unitsError(Math.max(fresh.totalUnits - fresh.unitsSold, 0));
      }

      const amount = units * property.unitPrice; // server computed, never from the client
      const [investment] = await Investment.create(
        [
          {
            investorId: user._id,
            propertyId,
            units,
            amount,
            originalUnits: units,
            originalAmount: amount,
            idempotencyKey,
          },
        ],
        { session }
      );
      await ledger.post(
        {
          userId: user._id,
          type: 'INVESTMENT',
          direction: 'DEBIT',
          amount,
          ref: { type: 'Investment', id: investment._id },
          description: `Investment: ${units} units of ${property.title}`,
        },
        session
      );
      await Holding.findOneAndUpdate(
        { investorId: user._id, propertyId },
        { $inc: { units, invested: amount } },
        { upsert: true, new: true, session }
      );

      const update = { fundingPct: pct(property.unitsSold, property.totalUnits) };
      if (property.unitsSold === property.totalUnits) {
        const commission = property.brokerId
          ? percentOf(property.valuation, settings.brokerCommissionPct)
          : 0;
        Object.assign(update, { status: 'FUNDED', fundedAt: new Date(), commissionAmount: commission });
        if (commission > 0) {
          await ledger.post(
            {
              userId: property.brokerId,
              type: 'COMMISSION',
              direction: 'CREDIT',
              amount: commission,
              ref: { type: 'Property', id: property._id },
              description: `Commission: ${property.title} fully funded`,
            },
            session
          );
        }
      }
      property = await Property.findOneAndUpdate({ _id: propertyId }, { $set: update }, { new: true, session });

      if (property.status === 'FUNDED') {
        fundedProperty = property;
        const holders = await Holding.find({ propertyId, units: { $gt: 0 } }).session(session);
        const recipients = [property.brokerId, ...holders.map((h) => h.investorId)].filter(Boolean);
        await notify(
          recipients.map((userId) => ({
            userId,
            type: 'FUNDING_COMPLETE',
            title: 'Property fully funded',
            body: `${property.title} is now fully funded.`,
            link: `/properties/${property._id}`,
          })),
          session
        );
      }

      const wallet = await ledger.getWallet(user._id, session);
      return buildResult(investment, property, wallet.available);
    });

    if (fundedProperty) {
      const holders = await Holding.find({ propertyId }).select('investorId');
      emailUsers(
        holders.map((h) => h.investorId),
        'Property fully funded',
        `${fundedProperty.title} is now fully funded.`
      );
    }
    return result;
  } catch (err) {
    // Two identical requests at the same time: if the other one already succeeded, return its result
    if (idempotencyKey) {
      const existing = await Investment.findOne({ investorId: user._id, idempotencyKey });
      if (existing) return replayResult(user, existing, propertyId, units);
    }
    throw err;
  }
}

module.exports = { invest, preview, maxUnitsFor };
