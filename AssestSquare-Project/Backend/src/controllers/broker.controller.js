const Property = require('../models/Property');
const Investment = require('../models/Investment');
const Enquiry = require('../models/Enquiry');
const Transaction = require('../models/Transaction');
const ledger = require('../services/ledger.service');
const { investorRows } = require('./property.controller');
const { monthlySeries, total } = require('../utils/series');
const { ok } = require('../utils/http');

exports.dashboard = async (req, res) => {
  const properties = await Property.find({ brokerId: req.user._id }).sort({ createdAt: -1 });
  const commissions = await Transaction.find({ userId: req.user._id, type: 'COMMISSION' }).sort({ createdAt: -1 });
  const wallet = await ledger.getWallet(req.user._id);
  const count = (...statuses) => properties.filter((p) => statuses.includes(p.status)).length;
  return ok(res, {
    kpis: {
      propertiesListed: properties.length,
      live: count('LIVE'),
      funded: count('FUNDED', 'HOLDING', 'SOLD'),
      pendingApproval: count('PENDING_APPROVAL'),
      rejected: count('REJECTED'),
      totalRaised: properties.reduce((s, p) => s + p.unitsSold * (p.unitPrice || 0), 0),
      commissionEarned: total(commissions, 'amount'),
      walletBalance: wallet.balance,
    },
    fundingByProperty: properties
      .filter((p) => p.totalUnits)
      .map((p) => ({ propertyId: p._id, name: p.title, fundingPct: p.fundingPct, status: p.status })),
    pendingApprovals: properties.filter((p) => p.status === 'PENDING_APPROVAL').map((p) => p.toView()),
    commissions,
  });
};

exports.analytics = async (req, res) => {
  const property = req.property;
  const purchases = await Investment.find({ propertyId: property._id, source: 'PRIMARY', status: { $ne: 'REFUNDED' } })
    .sort({ createdAt: 1 })
    .lean();
  const investors = await investorRows(req.user, property);
  let units = 0;
  const timeline = purchases.map((p) => {
    units += p.originalUnits;
    return { date: p.createdAt, units: p.originalUnits, cumulativeUnits: units, fundingPct: (units / property.totalUnits) * 100 };
  });
  return ok(res, {
    property: property.toView(),
    investorCount: investors.length,
    investors,
    fundingTimeline: timeline,
    monthlyRaised: monthlySeries(purchases, 'originalAmount'),
    enquiries: await Enquiry.find({ propertyId: property._id }).sort({ updatedAt: -1 }),
  });
};
