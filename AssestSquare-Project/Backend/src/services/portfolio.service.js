const Holding = require('../models/Holding');
const Transaction = require('../models/Transaction');
const ledger = require('./ledger.service');
const { pct, roiPct, projectedValue } = require('../utils/money');

const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;

/** ESTIMATE only: cost grown at the listing's expected appreciation since it was funded */
function estimateValue(invested, property, now = new Date()) {
  if (!['FUNDED', 'HOLDING'].includes(property.status) || !property.fundedAt) return invested;
  const years = Math.max((now - property.fundedAt) / YEAR_MS, 0);
  return projectedValue(invested, property.expectedAppreciationPct || 0, years);
}

function toRow(holding) {
  const p = holding.propertyId;
  const invested = holding.invested + holding.exitedCost;
  const currentValue = estimateValue(holding.invested, p);
  const returned = holding.payoutReceived + holding.tradeProceeds + holding.rentReceived;
  return {
    holdingId: holding._id,
    property: {
      _id: p._id,
      title: p.title,
      city: p.city,
      type: p.type,
      status: p.status,
      image: p.images?.[0]?.url || null,
    },
    units: holding.units,
    exitedUnits: holding.exitedUnits,
    ownershipPct: pct(holding.units, p.totalUnits),
    invested,
    activeInvested: holding.invested,
    currentValue,
    payoutReceived: holding.payoutReceived,
    tradeProceeds: holding.tradeProceeds,
    rentReceived: holding.rentReceived,
    roiPct: roiPct(currentValue + returned, invested),
    isEstimate: holding.units > 0,
  };
}

async function getHoldings(investorId) {
  const holdings = await Holding.find({ investorId }).populate('propertyId').sort({ createdAt: -1 });
  // Fully refunded positions have no cost left and are not shown
  return holdings.filter((h) => h.propertyId && h.invested + h.exitedCost > 0).map(toRow);
}

const sum = (rows, key) => rows.reduce((total, r) => total + r[key], 0);

/** Monthly series built from the real ledger (for Recharts) */
async function getHistory(investorId) {
  const rows = await Transaction.find({
    userId: investorId,
    type: { $in: ['INVESTMENT', 'REFUND', 'PAYOUT', 'RENT', 'TRADE'] },
  })
    .sort({ createdAt: 1 })
    .lean();
  const months = new Map();
  for (const t of rows) {
    const month = t.createdAt.toISOString().slice(0, 7);
    const m = months.get(month) || { month, invested: 0, payouts: 0 };
    const isPurchase = t.direction === 'DEBIT';
    if (isPurchase) m.invested += t.amount;
    else if (t.type === 'REFUND') m.invested -= t.amount;
    else m.payouts += t.amount;
    months.set(month, m);
  }
  let invested = 0;
  let payouts = 0;
  return [...months.values()].map((m) => {
    invested += m.invested;
    payouts += m.payouts;
    return { ...m, cumulativeInvested: invested, cumulativePayouts: payouts };
  });
}

async function getSummary(investorId) {
  const holdings = await getHoldings(investorId);
  const wallet = await ledger.getWallet(investorId);
  const active = holdings.filter((h) => h.units > 0);

  const totalInvested = sum(holdings, 'invested');
  const currentValue = sum(holdings, 'currentValue');
  const totalPayouts = sum(holdings, 'payoutReceived') + sum(holdings, 'rentReceived');
  const tradeProceeds = sum(holdings, 'tradeProceeds');
  const exitedCost = totalInvested - sum(holdings, 'activeInvested');
  const realised = totalPayouts + tradeProceeds;

  return {
    totals: {
      totalInvested,
      activeInvested: sum(holdings, 'activeInvested'),
      currentValue,
      totalPayouts,
      tradeProceeds,
      overallRoiPct: roiPct(currentValue + realised, totalInvested),
      realisedRoiPct: exitedCost ? roiPct(realised, exitedCost) : 0,
      propertiesCount: holdings.length,
      activeProperties: active.length,
      walletBalance: wallet.available,
    },
    allocation: active.map((h) => ({
      propertyId: h.property._id,
      name: h.property.title,
      value: h.activeInvested,
      pct: pct(h.activeInvested, sum(active, 'activeInvested')),
    })),
    history: await getHistory(investorId),
    holdings,
    note: 'currentValue is an estimate based on expected appreciation, not a guaranteed return.',
  };
}

module.exports = { getHoldings, getSummary, estimateValue };
