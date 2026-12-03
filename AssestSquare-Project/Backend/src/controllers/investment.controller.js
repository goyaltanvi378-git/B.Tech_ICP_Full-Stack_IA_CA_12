const Investment = require('../models/Investment');
const Property = require('../models/Property');
const Holding = require('../models/Holding');
const Payout = require('../models/Payout');
const Transaction = require('../models/Transaction');
const service = require('../services/investment.service');
const portfolio = require('../services/portfolio.service');
const { ok, created, paginate } = require('../utils/http');
const { pct } = require('../utils/money');
const { maskName } = require('../utils/mask');
const ApiError = require('../utils/ApiError');

exports.create = async (req, res) => {
  const key = req.get('Idempotency-Key')?.slice(0, 100) || undefined;
  const result = await service.invest(req.user, req.valid.body, key);
  const message = `You now own ${result.investment.ownershipPct}% of ${result.property.title} from this purchase`;
  return result.replayed ? ok(res, result, message) : created(res, result, message);
};

exports.preview = async (req, res) => {
  const { propertyId, units } = req.valid.body;
  return ok(res, await service.preview(req.user, propertyId, units));
};

exports.mine = async (req, res) => {
  const result = await paginate(
    Investment,
    { investorId: req.user._id },
    {
      ...req.valid.query,
      allowedSort: ['createdAt', 'amount'],
      populate: { path: 'propertyId', select: 'title city status totalUnits images' },
    }
  );
  return ok(res, result);
};

/** Admin, or the broker who owns the property (names masked for brokers) */
exports.byProperty = async (req, res) => {
  const property = await Property.findById(req.valid.params.propertyId);
  if (!property) throw ApiError.notFound('Property not found');
  const isAdmin = req.user.role === 'ADMIN';
  if (!isAdmin && String(property.brokerId) !== String(req.user._id)) throw ApiError.forbidden();
  const result = await paginate(
    Investment,
    { propertyId: property._id },
    { ...req.valid.query, allowedSort: ['createdAt', 'amount'], populate: { path: 'investorId', select: 'name email' } }
  );
  result.items = result.items.map((i) => ({
    _id: i._id,
    investor: isAdmin
      ? { _id: i.investorId._id, name: i.investorId.name, email: i.investorId.email }
      : { name: maskName(i.investorId.name) },
    units: i.originalUnits,
    amount: i.originalAmount,
    ownershipPct: pct(i.originalUnits, property.totalUnits),
    status: i.status,
    createdAt: i.createdAt,
  }));
  return ok(res, result);
};

exports.summary = async (req, res) => ok(res, await portfolio.getSummary(req.user._id));

exports.holdings = async (req, res) => ok(res, { items: await portfolio.getHoldings(req.user._id) });

exports.holdingDetail = async (req, res) => {
  const { propertyId } = req.valid.params;
  const holding = (await portfolio.getHoldings(req.user._id)).find((h) => String(h.property._id) === propertyId);
  if (!holding) throw ApiError.notFound('You have no holding in this property');
  const investments = await Investment.find({ investorId: req.user._id, propertyId }).sort({ createdAt: -1 });
  return ok(res, { holding, investments });
};

/** Sale payout history of the logged in investor */
exports.myPayouts = async (req, res) => {
  const rows = await Transaction.find({ userId: req.user._id, type: { $in: ['PAYOUT', 'RENT'] } }).sort({
    createdAt: -1,
  });
  const holdings = await Holding.find({ investorId: req.user._id }).populate('propertyId', 'title');
  return ok(res, {
    items: rows,
    byProperty: holdings
      .filter((h) => h.payoutReceived + h.rentReceived > 0)
      .map((h) => ({
        propertyId: h.propertyId._id,
        title: h.propertyId.title,
        salePayout: h.payoutReceived,
        rent: h.rentReceived,
      })),
  });
};

exports.allPayouts = async (req, res) => {
  const result = await paginate(Payout, {}, { ...req.valid.query, populate: { path: 'propertyId', select: 'title' } });
  return ok(res, result);
};
