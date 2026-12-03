// Tiny API client used by the smoke and concurrency scripts (needs a running, seeded server).
const BASE = process.env.API_URL || 'http://localhost:5000/api/v1';

async function api(method, path, { token, body, headers = {} } = {}) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, ...(await response.json()) };
}

function expect(result, status, label) {
  if (result.status !== status) {
    throw new Error(`${label}: expected ${status}, got ${result.status} ${JSON.stringify(result.error || result.data)}`);
  }
  console.log(`  PASS  ${label} (${status})`);
  return result.data;
}

const login = async (email, password) =>
  expect(await api('POST', '/auth/login', { body: { email, password } }), 200, `login ${email}`).accessToken;

/** Register an investor, approve KYC, add money through the mock gateway */
async function newInvestor(admin, label, amount) {
  const email = `${label}.${Date.now()}@test.com`;
  const reg = expect(
    await api('POST', '/auth/register', {
      body: { name: `Test ${label}`, email, phone: '9000000001', password: 'Investor@123', role: 'INVESTOR' },
    }),
    201,
    `register ${label}`
  );
  const token = reg.accessToken;
  expect(await api('POST', '/kyc', { token, body: { docs: [{ url: 'https://example.com/id.pdf' }] } }), 201, `${label} KYC`);
  expect(await api('PATCH', `/admin/kyc/${reg.user._id}`, { token: admin, body: { action: 'approve' } }), 200, `approve ${label}`);
  const order = expect(await api('POST', '/wallet/topup/order', { token, body: { amount } }), 201, `${label} order`);
  const paid = expect(await api('POST', '/wallet/topup/mock-pay', { token, body: { orderId: order.orderId } }), 200, `${label} mock pay`);
  expect(await api('POST', '/wallet/topup/verify', { token, body: paid }), 200, `${label} top-up`);
  expect(await api('POST', '/wallet/topup/verify', { token, body: paid }), 409, `${label} duplicate top-up blocked`);
  return { token, id: reg.user._id };
}

async function createLive(admin, broker, totalUnits) {
  const body = {
    title: `Test Property ${Date.now()}`,
    description: 'Created by a test script',
    type: 'APARTMENT',
    address: 'Test Road',
    city: 'Noida',
    areaSqft: 1000,
    images: [1, 2, 3].map((n) => ({ url: `https://picsum.photos/seed/t${n}/800/600` })),
    valuation: totalUnits * 1000000,
    totalUnits,
    minUnits: 1,
    expectedAppreciationPct: 12,
    rentalYieldPct: 3,
    holdingPeriodMonths: 24,
  };
  const { property } = expect(await api('POST', '/properties', { token: broker, body }), 201, 'create draft');
  expect(await api('POST', `/properties/${property._id}/submit`, { token: broker }), 200, 'submit');
  expect(await api('POST', `/properties/${property._id}/approve`, { token: admin }), 200, 'approve -> LIVE');
  return property;
}

module.exports = { api, expect, login, newInvestor, createLive };
