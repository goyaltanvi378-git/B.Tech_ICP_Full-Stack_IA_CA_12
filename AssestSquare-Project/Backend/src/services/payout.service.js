const Property = require('../models/Property');
const Investment = require('../models/Investment');
const Holding = require('../models/Holding');
const Payout = require('../models/Payout');
const Listing = require('../models/Listing');
const RentDistribution = require('../models/RentDistribution');
const ledger = require('./ledger.service');
const { getSettings } = require('./settings.service');
const { notify, emailUsers } = require('./notification.service');
const { audit } = require('./audit.service');
const { withTransaction } = require('../utils/transaction');
const { computePayout, distributeByUnits } = require('../utils/distribute');
const { mulDivFloor, roiPct } = require('../utils/money');
const ApiError = require('../utils/ApiError');

const alreadySold = () => ApiError.conflict('This property has already been sold', 'ALREADY_SOLD');

async function loadSellable(propertyId, session) {
  const property = await Property.findById(propertyId).session(session);
  if (!property) throw ApiError.notFound('Property not found');
  if (property.status === 'SOLD') throw alreadySold();
  if (property.status !== 'HOLDING') {
    throw ApiError.conflict('Only a property in HOLDING can be sold', 'ILLEGAL_TRANSITION');
  }
  return property;
}

const loadHolders = (propertyId, session) =>
  Holding.find({ propertyId, units: { $gt: 0 } })
    .sort({ createdAt: 1, _id: 1 })
    .session(session);

async function buildPayout(property, salePrice, session) {
  const settings = await getSettings(session);
  const holdings = await loadHolders(property._id, session);
  const result = computePayout({
    salePrice,
    platformFeePct: settings.platformFeePct,
    totalUnits: property.totalUnits,
    holders: holdings.map((h) => ({ investorId: h.investorId, units: h.units, invested: h.invested })),
  });
  return { result, holdings };
}

/** Preview the distribution without writing anything */
async function previewPayout(propertyId, salePrice) {
  const property = await loadSellable(propertyId, null);
  const { result } = await buildPayout(property, salePrice, null);
  const withNames = await Holding.find({ propertyId, units: { $gt: 0 } }).populate('investorId', 'name email');
  const people = new Map(withNames.map((h) => [String(h.investorId._id), h.investorId]));
  return {
    ...result,
    items: result.items.map((i) => ({
      ...i,
      name: people.get(String(i.investorId))?.name,
      email: people.get(String(i.investorId))?.email,
      ownershipPct: (i.units / property.totalUnits) * 100,
      roiPct: roiPct(i.amount, i.invested),
    })),
  };
}

/** Record the sale: credit every investor, record the fee, mark SOLD. One transaction, runs once. */
async function executePayout(propertyId, salePrice, adminId) {
  let title;
  let investorIds = [];
  try {
    const payout = await withTransaction(async (session) => {
      const property = await loadSellable(propertyId, session);
      if (await Payout.findOne({ propertyId }).session(session)) throw alreadySold();
      title = property.title;

      // Claim the sale first; a second concurrent request cannot match status HOLDING
      const claimed = await Property.findOneAndUpdate(
        { _id: propertyId, status: 'HOLDING' },
        { $set: { status: 'SOLD', salePrice, soldAt: new Date() } },
        { new: true, session }
      );
      if (!claimed) throw alreadySold();

      const { result, holdings } = await buildPayout(claimed, salePrice, session);
      const [doc] = await Payout.create(
        [
          {
            propertyId,
            salePrice,
            platformFeePct: result.platformFeePct,
            platformFee: result.platformFee,
            distributable: result.distributable,
            items: result.items.map(({ investorId, units, amount }) => ({ investorId, units, amount })),
            executedBy: adminId,
            executedAt: new Date(),
          },
        ],
        { session }
      );

      for (let index = 0; index < result.items.length; index += 1) {
        const item = result.items[index];
        const holding = holdings[index];
        if (item.amount > 0) {
          await ledger.post(
            {
              userId: item.investorId,
              type: 'PAYOUT',
              direction: 'CREDIT',
              amount: item.amount,
              ref: { type: 'Payout', id: doc._id },
              description: `Sale payout: ${property.title}`,
            },
            session
          );
        }
        await Holding.updateOne(
          { _id: holding._id },
          {
            $inc: {
              units: -holding.units,
              invested: -holding.invested,
              exitedUnits: holding.units,
              exitedCost: holding.invested,
              payoutReceived: item.amount,
            },
          },
          { session }
        );

        // Split this investor's payout over their purchase records
        const investments = await Investment.find({
          investorId: item.investorId,
          propertyId,
          status: 'ACTIVE',
        })
          .sort({ createdAt: 1, _id: 1 })
          .session(session);
        let left = item.amount;
        for (let i = 0; i < investments.length; i += 1) {
          const inv = investments[i];
          const share =
            i === investments.length - 1 ? left : mulDivFloor(item.amount, inv.units, item.units);
          left -= share;
          await Investment.updateOne(
            { _id: inv._id },
            { $set: { status: 'EXITED', payoutAmount: share } },
            { session }
          );
        }
      }

      if (result.platformFee > 0) {
        await ledger.post(
          {
            userId: null,
            type: 'FEE',
            direction: 'CREDIT',
            amount: result.platformFee,
            ref: { type: 'Payout', id: doc._id },
            description: `Platform fee: ${property.title}`,
          },
          session
        );
      }

      await Listing.updateMany({ propertyId, status: 'OPEN' }, { $set: { status: 'CANCELLED' } }, { session });
      investorIds = result.items.map((i) => i.investorId);
      await notify(
        result.items.map((i) => ({
          userId: i.investorId,
          type: 'PAYOUT_CREDITED',
          title: 'Payout credited',
          body: `Your share from the sale of ${property.title} is in your wallet.`,
          link: '/investor/wallet',
        })),
        session
      );
      await audit(adminId, 'PROPERTY_SOLD', 'Property', property._id, { salePrice }, session);
      return doc;
    });

    emailUsers(investorIds, 'Payout credited', `Your payout for ${title} has been credited to your wallet.`);
    return payout;
  } catch (err) {
    if (err.code === 11000) throw alreadySold();
    throw err;
  }
}

/** Monthly rent split by ownership (once per property per month) */
async function distributeRent(propertyId, { amount, month }, adminId) {
  try {
    return await withTransaction(async (session) => {
      const property = await Property.findById(propertyId).session(session);
      if (!property) throw ApiError.notFound('Property not found');
      if (property.status !== 'HOLDING') {
        throw ApiError.conflict('Rent can only be distributed while in HOLDING', 'NOT_IN_HOLDING');
      }
      // Touch the property so a concurrent sale or trade conflicts with this transaction
      await Property.updateOne({ _id: propertyId }, { $set: { updatedAt: new Date() } }, { session });
      const holdings = await loadHolders(propertyId, session);
      const { items } = distributeByUnits(
        amount,
        holdings.map((h) => ({ investorId: h.investorId, units: h.units })),
        property.totalUnits
      );
      const [doc] = await RentDistribution.create(
        [{ propertyId, month, amount, items, executedBy: adminId }],
        { session }
      );
      for (const item of items) {
        if (item.amount === 0) continue;
        await ledger.post(
          {
            userId: item.investorId,
            type: 'RENT',
            direction: 'CREDIT',
            amount: item.amount,
            ref: { type: 'RentDistribution', id: doc._id },
            description: `Rent ${month}: ${property.title}`,
          },
          session
        );
        await Holding.updateOne(
          { investorId: item.investorId, propertyId },
          { $inc: { rentReceived: item.amount } },
          { session }
        );
      }
      await notify(
        items.map((i) => ({
          userId: i.investorId,
          type: 'RENT_CREDITED',
          title: 'Rental income credited',
          body: `Rent for ${month} from ${property.title} is in your wallet.`,
          link: '/investor/wallet',
        })),
        session
      );
      await audit(adminId, 'RENT_DISTRIBUTED', 'Property', property._id, { amount, month }, session);
      return doc;
    });
  } catch (err) {
    if (err.code === 11000) {
      throw ApiError.conflict(`Rent for ${month} was already distributed`, 'ALREADY_DISTRIBUTED');
    }
    throw err;
  }
}

module.exports = { previewPayout, executePayout, distributeRent };
