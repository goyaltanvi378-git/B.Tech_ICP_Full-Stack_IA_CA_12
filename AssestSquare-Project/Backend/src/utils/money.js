// All money is stored as INTEGER PAISE (1 rupee = 100 paise). Never use floats for money.
// BigInt is used for multiply-then-divide so large values never lose precision.

/** floor(a * b / c) using exact integer arithmetic */
const mulDivFloor = (a, b, c) => Number((BigInt(a) * BigInt(b)) / BigInt(c));

/** pct% of amount (pct may have 2 decimals, e.g. 2.5) */
const percentOf = (amount, pct) => mulDivFloor(amount, Math.round(pct * 100), 10000);

/** Percentage rounded to 4 decimals, for display only */
const pct = (part, whole) => (whole ? Math.round((part / whole) * 100 * 10000) / 10000 : 0);

const roiPct = (returned, invested) => (invested ? pct(returned - invested, invested) : 0);

const projectedValue = (amount, appreciationPct, years) =>
  Math.round(amount * Math.pow(1 + appreciationPct / 100, years));

const formatINR = (paise) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paise / 100);

module.exports = { mulDivFloor, percentOf, pct, roiPct, projectedValue, formatINR };
