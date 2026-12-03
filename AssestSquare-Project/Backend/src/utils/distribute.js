const { mulDivFloor, percentOf } = require('./money');

/**
 * Split `amount` between holders in proportion to units (pure function, no DB).
 * share = floor(amount * units / totalUnits); the remainder goes to the largest holder,
 * so the shares ALWAYS add up to exactly `amount`.
 */
function distributeByUnits(amount, holders, totalUnits) {
  const held = holders.reduce((sum, h) => sum + h.units, 0);
  if (!holders.length || held !== totalUnits) {
    throw new Error(`Holdings (${held}) do not add up to total units (${totalUnits})`);
  }
  const items = holders.map((h) => ({ ...h, amount: mulDivFloor(amount, h.units, totalUnits) }));
  const remainder = amount - items.reduce((sum, i) => sum + i.amount, 0);
  const largest = items.reduce((best, i) => (i.units > best.units ? i : best), items[0]);
  largest.amount += remainder;
  return { items, remainder };
}

function computePayout({ salePrice, platformFeePct, holders, totalUnits }) {
  const platformFee = percentOf(salePrice, platformFeePct);
  const distributable = salePrice - platformFee;
  const { items, remainder } = distributeByUnits(distributable, holders, totalUnits);
  return { salePrice, platformFeePct, platformFee, distributable, remainder, items };
}

module.exports = { distributeByUnits, computePayout };
