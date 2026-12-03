// Pure logic tests: no database needed.  Run: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const { computePayout, distributeByUnits } = require('../src/utils/distribute');
const { percentOf, roiPct, pct, mulDivFloor } = require('../src/utils/money');
const { canTransition } = require('../src/utils/stateMachine');

const holders = [
  { investorId: 'aman', units: 20 },
  { investorId: 'priya', units: 50 },
  { investorId: 'karan', units: 400 },
  { investorId: 'others', units: 530 },
];

test('PS12 worked example: ₹1.4 Cr sale', () => {
  const r = computePayout({ salePrice: 1400000000, platformFeePct: 2, holders, totalUnits: 1000 });
  assert.equal(r.platformFee, 28000000);
  assert.equal(r.distributable, 1372000000);
  assert.deepEqual(r.items.slice(0, 3).map((i) => i.amount), [27440000, 68600000, 548800000]);
  assert.equal(roiPct(r.items[0].amount, 20000000), 37.2);
});

test('rounding remainder goes to the largest holder and the total is exact', () => {
  const r = distributeByUnits(100, [{ units: 1 }, { units: 1 }, { units: 1 }], 3);
  assert.deepEqual(r.items.map((i) => i.amount), [34, 33, 33]);
});

test('payouts always add up exactly', () => {
  for (let salePrice = 999999937; salePrice < 999999937 + 500; salePrice += 7) {
    const r = computePayout({ salePrice, platformFeePct: 2.5, holders, totalUnits: 1000 });
    assert.equal(r.items.reduce((s, i) => s + i.amount, 0) + r.platformFee, salePrice);
  }
});

test('large values keep full precision', () => {
  assert.equal(mulDivFloor(9999999999999, 999999, 1000000), 9999989999999);
});

test('holdings that do not cover all units are refused', () => {
  assert.throws(() => distributeByUnits(100, [{ units: 1 }], 3));
});

test('commission, ownership and loss ROI', () => {
  assert.equal(percentOf(1000000000, 1), 10000000);
  assert.equal(pct(20, 1000), 2);
  assert.equal(roiPct(90, 100), -10);
});

test('state machine allows only legal transitions', () => {
  assert.ok(canTransition('DRAFT', 'PENDING_APPROVAL'));
  assert.ok(canTransition('REJECTED', 'PENDING_APPROVAL'));
  assert.ok(canTransition('HOLDING', 'SOLD'));
  assert.ok(!canTransition('DRAFT', 'LIVE'));
  assert.ok(!canTransition('FUNDED', 'CANCELLED'));
  assert.ok(!canTransition('SOLD', 'HOLDING'));
});
