// Demo proof: two investors buy the last 10 units at the same moment. Exactly one must win.
const assert = require('node:assert/strict');
const { api, expect, login, newInvestor, createLive } = require('./lib/client');

async function main() {
  const admin = await login('admin@demo.com', 'Admin@123');
  const broker = await login('broker@demo.com', 'Broker@123');
  const property = await createLive(admin, broker, 100);
  const users = [];
  for (const label of ['a', 'b', 'c', 'd']) users.push(await newInvestor(admin, label, 100000000));
  const [a, b, c, d] = users;
  const buy = (who, units) =>
    api('POST', '/investments', { token: who.token, body: { propertyId: property._id, units } });

  expect(await buy(a, 45), 201, 'a buys 45');
  expect(await buy(b, 45), 201, 'b buys 45 (10 left)');
  const results = await Promise.all([buy(c, 10), buy(d, 10)]);
  console.log(results.map((r) => ({ status: r.status, error: r.error?.message })));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);

  const after = expect(await api('GET', `/properties/${property._id}`), 200, 'reload property');
  assert.equal(after.property.unitsSold, 100);
  assert.equal(after.property.status, 'FUNDED');
  console.log('\nCONCURRENCY TEST PASSED: exactly one succeeded, no over-funding');
}

main().catch((err) => {
  console.error('\nCONCURRENCY TEST FAILED:', err.message);
  process.exit(1);
});
