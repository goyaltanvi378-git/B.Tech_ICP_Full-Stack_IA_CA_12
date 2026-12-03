// Secondary market: investors trade units of FUNDED / HOLDING properties between themselves.
const Listing = require('../models/Listing');
const Property = require('../models/Property');
const Holding = require('../models/Holding');
const Investment = require('../models/Investment');
const ledger = require('./ledger.service');
const { getSettings } = require('./settings.service');
const { maxUnitsFor } = require('./investment.service');
const { notify } = require('./notification.service');
const { withTransaction } = require('../utils/transaction');
const { mulDivFloor } = require('../utils/money');
const ApiError = require('../utils/ApiError');

const TRADABLE = ['FUNDED', 'HOLDING'];

async function createListing(user, { propertyId, units, pricePerUnit }) {
  return withTransaction(async (session) => {
    const property = await Property.findOneAndUpdate(
      { _id: propertyId, status: { $in: TRADABLE } },
      { $set: { updatedAt: new Date() } }, // serialises concurrent listings on this property
      { new: true, session }
    );
    if (!property) {
      throw ApiError.conflict('Units can only be traded for FUNDED or HOLDING properties', 'NOT_TRADABLE');
    }
    const holding = await Holding.findOne({ investorId: user._id, propertyId }).session(session);
    const open = await Listing.find({ sellerId: user._id, propertyId, status: 'OPEN' }).session(session);
    const free = (holding?.units || 0) - open.reduce((s, l) => s + l.units, 0);
    if (units > free) throw ApiError.conflict(`You only have ${free} unlisted units`, 'INSUFFICIENT_UNITS');
    const [listing] = await Listing.create([{ sellerId: user._id, propertyId, units, pricePerUnit }], {
      session,
    });
    return listing;
  });
}

async function cancelListing(user, id) {
  const listing = await Listing.findOneAndUpdate(
    { _id: id, sellerId: user._id, status: 'OPEN' },
    { $set: { status: 'CANCELLED' } },
    { new: true }
  );
  if (!listing) throw ApiError.notFound('Open listing not found');
  return listing;
}

async function buyListing(buyer, id) {
  if (buyer.kyc.status !== 'APPROVED') {
    throw ApiError.forbidden('Your KYC must be approved before investing', 'KYC_REQUIRED');
  }
  return withTransaction(async (session) => {
    const listing = await Listing.findOneAndUpdate(
      { _id: id, status: 'OPEN', sellerId: { $ne: buyer._id } },
      { $set: { status: 'SOLD', buyerId: buyer._id, soldAt: new Date() } },
      { new: true, session }
    );
    if (!listing) throw ApiError.conflict('Listing is not available', 'LISTING_UNAVAILABLE');
    const { propertyId, sellerId, units } = listing;
    const property = await Property.findOneAndUpdate(
      { _id: propertyId, status: { $in: TRADABLE } },
      { $set: { updatedAt: new Date() } },
      { new: true, session }
    );
    if (!property) throw ApiError.conflict('Property is no longer tradable', 'NOT_TRADABLE');

    const settings = await getSettings(session);
    const mine = await Holding.findOne({ investorId: buyer._id, propertyId }).session(session);
    const cap = maxUnitsFor(property, settings);
    if ((mine?.units || 0) + units > cap) {
      throw ApiError.conflict(`You can own at most ${cap} units`, 'MAX_OWNERSHIP_EXCEEDED');
    }

    const total = units * listing.pricePerUnit;
    const ref = { type: 'Listing', id: listing._id };
    const description = `Secondary market: ${units} units of ${property.title}`;
    await ledger.post({ userId: buyer._id, type: 'TRADE', direction: 'DEBIT', amount: total, ref, description }, session);
    await ledger.post({ userId: sellerId, type: 'TRADE', direction: 'CREDIT', amount: total, ref, description }, session);

    // Remove units from the seller's purchases, oldest first
    const seller = await Holding.findOne({ investorId: sellerId, propertyId }).session(session);
    if (!seller || seller.units < units) {
      throw ApiError.conflict('Seller no longer owns these units', 'LISTING_UNAVAILABLE');
    }
    const purchases = await Investment.find({ investorId: sellerId, propertyId, status: 'ACTIVE' })
      .sort({ createdAt: 1, _id: 1 })
      .session(session);
    let left = units;
    let costMoved = 0;
    for (const inv of purchases) {
      if (left === 0) break;
      const take = Math.min(left, inv.units);
      const cost = take === inv.units ? inv.amount : mulDivFloor(inv.amount, take, inv.units);
      await Investment.updateOne(
        { _id: inv._id },
        {
          $inc: { units: -take, amount: -cost },
          $set: { status: take === inv.units ? 'EXITED' : 'ACTIVE' },
        },
        { session }
      );
      left -= take;
      costMoved += cost;
    }
    await Holding.updateOne(
      { _id: seller._id },
      {
        $inc: {
          units: -units,
          invested: -costMoved,
          exitedUnits: units,
          exitedCost: costMoved,
          tradeProceeds: total,
        },
      },
      { session }
    );
    await Holding.findOneAndUpdate(
      { investorId: buyer._id, propertyId },
      { $inc: { units, invested: total } },
      { upsert: true, new: true, session }
    );
    await Investment.create(
      [
        {
          investorId: buyer._id,
          propertyId,
          units,
          amount: total,
          originalUnits: units,
          originalAmount: total,
          source: 'SECONDARY',
        },
      ],
      { session }
    );
    await notify(
      [
        {
          userId: sellerId,
          type: 'UNITS_SOLD',
          title: 'Your units were sold',
          body: `${units} units of ${property.title} were bought.`,
          link: '/investor/wallet',
        },
      ],
      session
    );
    return listing;
  });
}

module.exports = { createListing, cancelListing, buyListing };
