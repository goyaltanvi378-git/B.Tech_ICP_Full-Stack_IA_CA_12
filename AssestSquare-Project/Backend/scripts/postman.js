// Regenerates docs/postman_collection.json
const fs = require('fs');
const path = require('path');

const bank = { accountName: 'Demo User', accountNumber: '123456789', ifsc: 'DEMO0123456' };
const property = {
  title: '2BHK, Sector 150', description: 'Sample listing', type: 'APARTMENT', address: 'Sector 150',
  city: 'Noida', state: 'Uttar Pradesh', pincode: '201301', geo: { lat: 28.44, lng: 77.47 }, areaSqft: 1200,
  images: [1, 2, 3].map((n) => ({ url: `https://picsum.photos/seed/p${n}/800/600` })),
  documents: [{ url: 'https://example.com/deed.pdf', name: 'Deed' }],
  valuation: 1000000000, totalUnits: 1000, minUnits: 1, expectedAppreciationPct: 12, rentalYieldPct: 3,
  holdingPeriodMonths: 36,
};

// [name, method, path, token, body]
const folders = {
  Auth: [
    ['Login admin', 'POST', '/auth/login', null, { email: 'admin@demo.com', password: 'Admin@123' }],
    ['Login broker', 'POST', '/auth/login', null, { email: 'broker@demo.com', password: 'Broker@123' }],
    ['Login investor', 'POST', '/auth/login', null, { email: 'investor@demo.com', password: 'Investor@123' }],
    ['Register', 'POST', '/auth/register', null, { name: 'New User', email: 'new@demo.com', phone: '9000000000', password: 'Investor@123', role: 'INVESTOR' }],
    ['Refresh', 'POST', '/auth/refresh'],
    ['Logout', 'POST', '/auth/logout'],
    ['Me', 'GET', '/auth/me', 'investor'],
    ['Update profile', 'PATCH', '/auth/me', 'investor', { name: 'Aman Sharma' }],
    ['Change password', 'POST', '/auth/change-password', 'investor', { currentPassword: 'Investor@123', newPassword: 'Investor@456' }],
    ['Forgot password', 'POST', '/auth/forgot-password', null, { email: 'investor@demo.com' }],
    ['Reset password', 'POST', '/auth/reset-password/{{resetToken}}', null, { password: 'Investor@123' }],
  ],
  Public: [
    ['Health', 'GET', '/health'],
    ['Platform stats', 'GET', '/public/stats'],
    ['Marketplace', 'GET', '/properties?page=1&limit=12&sort=-createdAt'],
    ['Property detail', 'GET', '/properties/{{propertyId}}'],
    ['Return calculator', 'GET', '/properties/{{propertyId}}/calculator?amount=20000000&years=3'],
  ],
  Properties: [
    ['Create draft', 'POST', '/properties', 'broker', property],
    ['Update', 'PATCH', '/properties/{{propertyId}}', 'broker', { description: 'Updated' }],
    ['Delete', 'DELETE', '/properties/{{propertyId}}', 'broker'],
    ['Submit', 'POST', '/properties/{{propertyId}}/submit', 'broker'],
    ['Approve', 'POST', '/properties/{{propertyId}}/approve', 'admin'],
    ['Reject', 'POST', '/properties/{{propertyId}}/reject', 'admin', { reason: 'Documents unclear' }],
    ['Move to HOLDING', 'POST', '/properties/{{propertyId}}/status', 'admin', { status: 'HOLDING' }],
    ['Cancel with refunds', 'POST', '/properties/{{propertyId}}/status', 'admin', { status: 'CANCELLED', reason: 'Not funded' }],
    ['Payout preview', 'GET', '/properties/{{propertyId}}/payout-preview?salePrice=1400000000', 'admin'],
    ['Sell', 'POST', '/properties/{{propertyId}}/sell', 'admin', { salePrice: 1400000000 }],
    ['Payout record', 'GET', '/properties/{{propertyId}}/payout', 'admin'],
    ['Distribute rent', 'POST', '/properties/{{propertyId}}/rent', 'admin', { amount: 2500000, month: '2026-12' }],
    ['Rent history', 'GET', '/properties/{{propertyId}}/rent', 'admin'],
    ['Investors of property', 'GET', '/properties/{{propertyId}}/investors', 'admin'],
  ],
  Broker: [
    ['Dashboard', 'GET', '/broker/dashboard', 'broker'],
    ['My properties', 'GET', '/broker/properties', 'broker'],
    ['Property analytics', 'GET', '/broker/properties/{{propertyId}}/analytics', 'broker'],
  ],
  Investor: [
    ['Preview investment', 'POST', '/investments/preview', 'investor', { propertyId: '{{propertyId}}', units: 20 }],
    ['Invest', 'POST', '/investments', 'investor', { propertyId: '{{propertyId}}', units: 20 }],
    ['My investments', 'GET', '/investments/me', 'investor'],
    ['Investments by property', 'GET', '/investments/property/{{propertyId}}', 'admin'],
    ['Portfolio summary', 'GET', '/portfolio/summary', 'investor'],
    ['Holdings', 'GET', '/portfolio/holdings', 'investor'],
    ['Holding detail', 'GET', '/portfolio/holdings/{{propertyId}}', 'investor'],
    ['My payouts', 'GET', '/payouts/me', 'investor'],
    ['All payouts', 'GET', '/payouts', 'admin'],
    ['Submit KYC', 'POST', '/kyc', 'investor', { docs: [{ url: 'https://example.com/dummy-id.pdf', name: 'Dummy ID' }] }],
    ['My KYC', 'GET', '/kyc/me', 'investor'],
  ],
  Wallet: [
    ['Wallet', 'GET', '/wallet', 'investor'],
    ['Top-up order', 'POST', '/wallet/topup/order', 'investor', { amount: 50000000 }],
    ['Mock pay (mock mode only)', 'POST', '/wallet/topup/mock-pay', 'investor', { orderId: '{{orderId}}' }],
    ['Verify top-up', 'POST', '/wallet/topup/verify', 'investor', { orderId: '{{orderId}}', paymentId: '{{paymentId}}', signature: '{{signature}}' }],
    ['Withdraw', 'POST', '/wallet/withdraw', 'investor', { amount: 100000, bankDetails: bank }],
    ['My withdrawals', 'GET', '/wallet/withdrawals', 'investor'],
    ['Transactions', 'GET', '/transactions?type=TOPUP', 'investor'],
  ],
  Engagement: [
    ['New enquiry', 'POST', '/enquiries', 'investor', { propertyId: '{{propertyId}}', message: 'Is rent paid monthly?' }],
    ['Enquiries', 'GET', '/enquiries', 'investor'],
    ['Enquiry thread', 'GET', '/enquiries/{{enquiryId}}', 'investor'],
    ['Reply', 'POST', '/enquiries/{{enquiryId}}/reply', 'broker', { message: 'Yes.' }],
    ['Close enquiry', 'PATCH', '/enquiries/{{enquiryId}}/close', 'investor'],
    ['Notifications', 'GET', '/notifications', 'investor'],
    ['Mark read', 'PATCH', '/notifications/{{notificationId}}/read', 'investor'],
    ['Mark all read', 'PATCH', '/notifications/read-all', 'investor'],
    ['Upload files (form-data: files)', 'POST', '/uploads', 'broker'],
  ],
  'Secondary market': [
    ['Open listings', 'GET', '/market/listings', 'investor'],
    ['My listings', 'GET', '/market/listings/mine', 'investor'],
    ['List units', 'POST', '/market/listings', 'investor', { propertyId: '{{propertyId}}', units: 5, pricePerUnit: 1100000 }],
    ['Cancel listing', 'DELETE', '/market/listings/{{listingId}}', 'investor'],
    ['Buy listing', 'POST', '/market/listings/{{listingId}}/buy', 'investor'],
  ],
  Admin: [
    ['Stats', 'GET', '/admin/stats', 'admin'],
    ['All properties', 'GET', '/admin/properties?status=PENDING_APPROVAL', 'admin'],
    ['Users', 'GET', '/admin/users?role=BROKER', 'admin'],
    ['User detail', 'GET', '/admin/users/{{userId}}', 'admin'],
    ['Update user', 'PATCH', '/admin/users/{{userId}}', 'admin', { brokerApproved: true }],
    ['KYC queue', 'GET', '/admin/kyc?status=PENDING', 'admin'],
    ['Decide KYC', 'PATCH', '/admin/kyc/{{userId}}', 'admin', { action: 'approve' }],
    ['Withdrawals', 'GET', '/admin/withdrawals?status=PENDING', 'admin'],
    ['Decide withdrawal', 'PATCH', '/admin/withdrawals/{{withdrawalId}}', 'admin', { action: 'approve' }],
    ['Settings', 'GET', '/admin/settings', 'admin'],
    ['Update settings', 'PATCH', '/admin/settings', 'admin', { platformFeePct: 2, brokerCommissionPct: 1, maxOwnershipPct: 49 }],
    ['Audit logs', 'GET', '/admin/audit-logs', 'admin'],
  ],
};

const saveToken = [
  'const body = pm.response.json();',
  'if (body.data && body.data.accessToken) {',
  "  pm.collectionVariables.set(body.data.user.role.toLowerCase() + 'Token', body.data.accessToken);",
  '}',
];

const request = ([name, method, url, token, body]) => ({
  name,
  ...(name.startsWith('Login') ? { event: [{ listen: 'test', script: { exec: saveToken } }] } : {}),
  request: {
    method,
    url: `{{baseUrl}}${url}`,
    header: [
      ...(token ? [{ key: 'Authorization', value: `Bearer {{${token}Token}}` }] : []),
      ...(body ? [{ key: 'Content-Type', value: 'application/json' }] : []),
    ],
    ...(body ? { body: { mode: 'raw', raw: JSON.stringify(body, null, 2) } } : {}),
    ...(url === '/uploads' ? { body: { mode: 'formdata', formdata: [{ key: 'files', type: 'file', src: [] }] } } : {}),
  },
});

const variables = ['adminToken', 'brokerToken', 'investorToken', 'propertyId', 'userId', 'orderId', 'paymentId',
  'signature', 'withdrawalId', 'enquiryId', 'notificationId', 'listingId', 'resetToken'];

const collection = {
  info: { name: 'PS12 Fractional Real Estate API', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' },
  variable: [{ key: 'baseUrl', value: 'http://localhost:5000/api/v1' }, ...variables.map((key) => ({ key, value: '' }))],
  item: Object.entries(folders).map(([name, list]) => ({ name, item: list.map(request) })),
};

const out = path.join(__dirname, '..', 'docs', 'postman_collection.json');
fs.writeFileSync(out, JSON.stringify(collection, null, 2));
console.log(`Wrote ${Object.values(folders).flat().length} requests to ${out}`);
