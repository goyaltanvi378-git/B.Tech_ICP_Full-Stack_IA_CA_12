const Property = require('../models/Property');
const Holding = require('../models/Holding');
const User = require('../models/User');
const Payout = require('../models/Payout');
const RentDistribution = require('../models/RentDistribution');
const service = require('../services/property.service');
const payouts = require('../services/payout.service');
const { PUBLIC_STATUSES, ROLES } = require('../utils/constants');
const { ok, created, paginate, escapeRegex } = require('../utils/http');
const { pct, projectedValue } = require('../utils/money');
const { maskName } = require('../utils/mask');
const ApiError = require('../utils/ApiError');

const SORTS = ['createdAt', 'unitPrice', 'fundingPct', 'expectedAppreciationPct', 'valuation', 'title'];

function buildFilter(q) {
  const filter = {};
  if (q.city) filter.city = new RegExp(`^${escapeRegex(q.city)}$`, 'i');
  if (q.type) filter.type = q.type;
  if (q.brokerId) filter.brokerId = q.brokerId;
  if (q.minPrice !== undefined || q.maxPrice !== undefined) {
    filter.unitPrice = {};
    if (q.minPrice !== undefined) filter.unitPrice.$gte = q.minPrice;
    if (q.maxPrice !== undefined) filter.unitPrice.$lte = q.maxPrice;
  }
  if (q.minFunding !== undefined || q.maxFunding !== undefined) {
    filter.fundingPct = {};
    if (q.minFunding !== undefined) filter.fundingPct.$gte = q.minFunding;
    if (q.maxFunding !== undefined) filter.fundingPct.$lte = q.maxFunding;
  }
  if (q.search) {
    const re = new RegExp(escapeRegex(q.search), 'i');
    filter.$or = [{ title: re }, { city: re }, { address: re }];
  }
  return filter;
}

async function listWith(req, res, base) {
  const q = req.valid.query;
  const result = await paginate(
    Property,
    { ...buildFilter(q), ...base },
    { ...q, allowedSort: SORTS, populate: { path: 'brokerId', select: 'name' } }
  );
  result.items = result.items.map((p) => p.toView());
  return ok(res, result);
}

/** Public marketplace: LIVE and FUNDED by default; other public statuses on request */
exports.marketplace = (req, res) => {
  const { status } = req.valid.query;
  if (status && !PUBLIC_STATUSES.includes(status)) throw ApiError.forbidden('That status is not public');
  return listWith(req, res, { status: status || { $in: ['LIVE', 'FUNDED'] } });
};

exports.adminList = (req, res) => {
  const { status } = req.valid.query;
  return listWith(req, res, status ? { status } : {});
};

exports.brokerList = async (req, res) => {
  const q = req.valid.query;
  const filter = { ...buildFilter(q), brokerId: req.user._id, ...(q.status ? { status: q.status } : {}) };
  const result = await paginate(Property, filter, { ...q, allowedSort: SORTS });
  result.items = await Promise.all(
    result.items.map(async (p) => ({
      ...p.toView(),
      investorCount: await Holding.countDocuments({ propertyId: p._id, units: { $gt: 0 } }),
      amountRaised: p.unitsSold * (p.unitPrice || 0),
    }))
  );
  return ok(res, result);
};

async function canView(user, property) {
  if (PUBLIC_STATUSES.includes(property.status)) return true;
  if (!user) return false;
  if (user.role === ROLES.ADMIN || service.isOwner(user, property)) return true;
  return Boolean(await Holding.findOne({ investorId: user._id, propertyId: property._id }));
}

async function findVisible(req) {
  const property = await Property.findById(req.params.id);
  if (!property || !(await canView(req.user, property))) throw ApiError.notFound('Property not found');
  return property;
}

exports.detail = async (req, res) => {
  const property = await findVisible(req);
  const manager = req.user && (req.user.role === ROLES.ADMIN || service.isOwner(req.user, property));
  const view = property.toView();
  if (view.brokerId) view.broker = await User.findById(view.brokerId).select('name');
  view.investorCount = await Holding.countDocuments({ propertyId: property._id, units: { $gt: 0 } });
  if (!manager) {
    delete view.createdBy;
    delete view.approvedBy;
    delete view.rejectionReason;
    delete view.commissionAmount;
  }
  return ok(res, { property: view });
};

/** Return calculator (illustration only, no writes) */
exports.calculator = async (req, res) => {
  const property = await findVisible(req);
  if (!property.unitPrice) throw ApiError.badRequest('Pricing is not set yet');
  const { years, amount: wanted } = req.valid.query;
  const units = req.valid.query.units || Math.floor(wanted / property.unitPrice);
  const amount = units * property.unitPrice;
  const value = projectedValue(amount, property.expectedAppreciationPct || 0, years);
  const rent = Math.round((amount * (property.rentalYieldPct || 0) * years) / 100);
  return ok(res, {
    units,
    amount,
    ownershipPct: pct(units, property.totalUnits),
    years,
    projectedValue: value,
    projectedRentalIncome: rent,
    series: Array.from({ length: Math.floor(years) + 1 }, (_, year) => ({
      year,
      value: projectedValue(amount, property.expectedAppreciationPct || 0, year),
    })),
    note: 'Illustrative projection only. Returns are not guaranteed.',
  });
};

async function assertBroker(brokerId) {
  if (!brokerId) return;
  const broker = await User.findOne({ _id: brokerId, role: ROLES.BROKER, brokerApproved: true, isActive: true });
  if (!broker) throw ApiError.badRequest('brokerId must be an active, approved broker', 'VALIDATION_ERROR');
}

exports.create = async (req, res) => {
  if (req.user.role === ROLES.ADMIN) await assertBroker(req.valid.body.brokerId);
  const property = await service.createProperty(req.user, req.valid.body);
  return created(res, { property: property.toView() }, 'Draft saved');
};

exports.update = async (req, res) => {
  if (req.user.role === ROLES.ADMIN) await assertBroker(req.valid.body.brokerId);
  const property = await service.updateProperty(req.user, req.property, req.valid.body);
  return ok(res, { property: property.toView() }, 'Property updated');
};

exports.remove = async (req, res) => {
  await service.remove(req.user, req.property);
  return ok(res, null, 'Property deleted');
};

exports.submit = async (req, res) => {
  const property = await service.submit(req.user, req.property);
  return ok(res, { property: property.toView() }, 'Submitted for approval');
};

exports.approve = async (req, res) => {
  const property = await service.review(req.user, req.property, true);
  return ok(res, { property: property.toView() }, 'Property is now LIVE');
};

exports.reject = async (req, res) => {
  const property = await service.review(req.user, req.property, false, req.valid.body.reason);
  return ok(res, { property: property.toView() }, 'Property rejected');
};

exports.changeStatus = async (req, res) => {
  const { status, reason } = req.valid.body;
  const property =
    status === 'HOLDING'
      ? await service.confirmHolding(req.user, req.property)
      : await service.cancel(req.user, req.property._id, reason || 'Cancelled by admin');
  return ok(res, { property: property.toView() }, `Property is now ${property.status}`);
};

exports.payoutPreview = async (req, res) =>
  ok(res, await payouts.previewPayout(req.property._id, req.valid.query.salePrice));

exports.sell = async (req, res) => {
  const payout = await payouts.executePayout(req.property._id, req.valid.body.salePrice, req.user._id);
  return ok(res, { payout }, 'Sale recorded and payouts credited');
};

exports.getPayout = async (req, res) => {
  const payout = await Payout.findOne({ propertyId: req.property._id }).populate('items.investorId', 'name email');
  if (!payout) throw ApiError.notFound('No payout for this property');
  return ok(res, { payout });
};

exports.distributeRent = async (req, res) => {
  const distribution = await payouts.distributeRent(req.property._id, req.valid.body, req.user._id);
  return created(res, { distribution }, 'Rent distributed');
};

exports.listRent = async (req, res) => {
  const items = await RentDistribution.find({ propertyId: req.property._id }).sort({ month: -1 });
  // Brokers see totals only, not who received what
  const data =
    req.user.role === ROLES.ADMIN ? items : items.map((d) => ({ _id: d._id, month: d.month, amount: d.amount }));
  return ok(res, { items: data });
};

/** Investors and their units. Brokers see initials only. */
async function investorRows(user, property) {
  const holdings = await Holding.find({ propertyId: property._id, units: { $gt: 0 } })
    .populate('investorId', 'name email')
    .sort({ units: -1 });
  return holdings.map((h) => ({
    ...(user.role === ROLES.ADMIN
      ? { investorId: h.investorId._id, name: h.investorId.name, email: h.investorId.email }
      : { name: maskName(h.investorId.name) }),
    units: h.units,
    invested: h.invested,
    ownershipPct: pct(h.units, property.totalUnits),
  }));
}

exports.investorRows = investorRows;
exports.investors = async (req, res) => ok(res, { items: await investorRows(req.user, req.property) });
