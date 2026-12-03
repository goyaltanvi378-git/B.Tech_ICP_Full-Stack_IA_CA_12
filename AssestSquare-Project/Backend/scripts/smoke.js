// End-to-end check against a running server (mock payments, seeded database).
const assert = require('node:assert/strict');
const { api, expect, login, newInvestor, createLive } = require('./lib/client');

async function main() {
  const admin = await login('admin@demo.com', 'Admin@123');
  const broker = await login('broker@demo.com', 'Broker@123');
  const property = await createLive(admin, broker, 100);
  const one = await newInvestor(admin, 'one', 100000000);
  const two = await newInvestor(admin, 'two', 100000000);
  const three = await newInvestor(admin, 'three', 100000000);
  const id = property._id;
  const buy = (who, units, headers) =>
    api('POST', '/investments', { token: who.token, body: { propertyId: id, units }, headers });

  expect(await api('POST', `/properties/${id}/approve`, { token: one.token }), 403, 'investor cannot approve');
  expect(await api('GET', '/admin/stats', { token: broker }), 403, 'broker cannot see admin stats');
  expect(await api('PATCH', `/properties/${id}`, { token: broker, body: { valuation: 200000000 } }), 403, 'valuation locked');
  expect(await buy(one, 60), 409, '49% cap enforced');

  const first = expect(await buy(one, 40, { 'Idempotency-Key': `k-${id}` }), 201, 'invest 40');
  const again = expect(await buy(one, 40, { 'Idempotency-Key': `k-${id}` }), 200, 'double click replayed');
  assert.equal(again.investment._id, first.investment._id);
  expect(await buy(two, 40), 201, 'invest 40 more');
  expect(await buy(three, 21), 409, 'cannot over-fund');
  const last = expect(await buy(three, 20), 201, 'buy last 20');
  assert.equal(last.property.status, 'FUNDED');

  expect(await api('POST', `/properties/${id}/status`, { token: admin, body: { status: 'HOLDING' } }), 200, 'HOLDING');
  const preview = expect(await api('GET', `/properties/${id}/payout-preview?salePrice=140000001`, { token: admin }), 200, 'preview');
  assert.equal(preview.items.reduce((s, i) => s + i.amount, 0), preview.distributable);
  expect(await api('POST', `/properties/${id}/sell`, { token: admin, body: { salePrice: 140000001 } }), 200, 'sell');
  expect(await api('POST', `/properties/${id}/sell`, { token: admin, body: { salePrice: 140000001 } }), 409, 'second sell blocked');

  const summary = expect(await api('GET', '/portfolio/summary', { token: one.token }), 200, 'portfolio');
  assert.equal(summary.holdings[0].roiPct, 37.2);
  const wallet = expect(await api('GET', '/wallet', { token: one.token }), 200, 'wallet');
  assert.equal(wallet.balance, wallet.ledgerBalance);
  console.log('\nSMOKE TEST PASSED');
}

main().catch((err) => {
  console.error('\nSMOKE TEST FAILED:', err.message);
  process.exit(1);
});
