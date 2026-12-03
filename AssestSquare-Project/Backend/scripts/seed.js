// Demo data created THROUGH the real services, so ledger, holdings and payouts are consistent.
// All people, documents and prices are SAMPLE data.
const mongoose = require('mongoose');
const env = require('../src/config/env');
const { connectDB } = require('../src/config/db');
const User = require('../src/models/User');
const { hashPassword } = require('../src/services/auth.service');
const { getSettings } = require('../src/services/settings.service');
const ledger = require('../src/services/ledger.service');
const properties = require('../src/services/property.service');
const { invest } = require('../src/services/investment.service');
const wallets = require('../src/services/wallet.service');
const { sign } = require('../src/services/payment.service');
const TopupOrder = require('../src/models/TopupOrder');
const payouts = require('../src/services/payout.service');

const L = 100000 * 100; // one lakh rupees in paise
const CR = 100 * L;
const PDF = 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf';

const images = (seed) =>
  [1, 2, 3, 4].map((n) => ({ url: `https://picsum.photos/seed/${seed}-${n}/1200/800`, name: `Photo ${n}` }));

async function makeUser(name, email, password, role, extra = {}) {
  return User.create({
    name,
    email,
    phone: '9000000000',
    role,
    passwordHash: await hashPassword(password),
    ...extra,
  });
}

async function topUp(user, amount) {
  const orderId = `order_seed_${new mongoose.Types.ObjectId()}`;
  const paymentId = `pay_seed_${new mongoose.Types.ObjectId()}`;
  // Seed always writes MOCK orders, whatever PAYMENT_MODE is configured
  await TopupOrder.create({ userId: user._id, orderId, amount, mode: 'mock' });
  await wallets.verifyTopup(user, { orderId, paymentId, signature: sign(orderId, paymentId) });
}

function listing(title, city, state, type, valuation, totalUnits, seed, geo) {
  return {
    title,
    city,
    state,
    type,
    valuation,
    totalUnits,
    geo,
    description: `Sample listing: ${title} in ${city}. Demo data for an academic project.`,
    address: `${title}, ${city}`,
    pincode: '201301',
    areaSqft: 1200,
    images: images(seed),
    documents: [
      { url: PDF, name: 'Title deed (sample).pdf' },
      { url: PDF, name: 'Valuation report (sample).pdf' },
    ],
    minUnits: 1,
    expectedAppreciationPct: 12,
    rentalYieldPct: 3,
    holdingPeriodMonths: 36,
  };
}

async function main() {
  if (env.isProd) throw new Error('Refusing to seed a production database');
  await connectDB();

  if (await User.countDocuments()) {
    if (!process.argv.includes('--reset')) {
      throw new Error('Database is not empty. Run `npm run seed:reset` to ERASE it and seed again.');
    }
    await mongoose.connection.db.dropDatabase();
    // rebuild collections and unique indexes (init() would not run a second time)
    for (const model of Object.values(mongoose.models)) await model.syncIndexes();
  }
  await getSettings();

  const admin = await makeUser('Platform Admin', 'admin@demo.com', 'Admin@123', 'ADMIN');
  const broker = await makeUser('Rohit Verma', 'broker@demo.com', 'Broker@123', 'BROKER', { brokerApproved: true });
  await makeUser('Neha Pending', 'broker2@demo.com', 'Broker@123', 'BROKER');
  await ledger.getWallet(broker._id);

  const approvedKyc = { kyc: { status: 'APPROVED', docs: [{ url: PDF, name: 'Dummy ID.pdf' }] } };
  const investors = [];
  for (const [name, email] of [
    ['Aman Sharma', 'investor@demo.com'],
    ['Priya Nair', 'priya@demo.com'],
    ['Karan Mehta', 'karan@demo.com'],
    ['Sneha Iyer', 'sneha@demo.com'],
    ['Vikram Rao', 'vikram@demo.com'],
    ['Anita Das', 'anita@demo.com'],
  ]) {
    const user = await makeUser(name, email, 'Investor@123', 'INVESTOR', approvedKyc);
    await topUp(user, 3 * CR);
    investors.push(user);
  }
  await makeUser('Ravi KycPending', 'kyc@demo.com', 'Investor@123', 'INVESTOR', {
    kyc: { status: 'PENDING', docs: [{ url: PDF, name: 'Dummy ID.pdf' }], submittedAt: new Date() },
  });
  const [aman, priya, karan, sneha, vikram, anita] = investors;

  const draft = async (data) => properties.createProperty(broker, data);
  const live = async (data) => {
    const submitted = await properties.submit(broker, await draft(data));
    return properties.review(admin, submitted, true);
  };
  const buy = (user, property, units) => invest(user, { propertyId: property._id, units });
  // Fills a property completely while respecting the 49% cap
  const fund = async (property) => {
    await buy(aman, property, 20);
    await buy(priya, property, 50);
    await buy(karan, property, 400);
    await buy(sneha, property, 250);
    await buy(vikram, property, 200);
    await buy(anita, property, 80);
  };

  // 2 LIVE, partly funded
  const live1 = await live(listing('2BHK, Sector 150', 'Noida', 'Uttar Pradesh', 'APARTMENT', CR, 1000, 'noida', { lat: 28.44, lng: 77.47 }));
  await buy(aman, live1, 20);
  await buy(priya, live1, 150);
  await buy(karan, live1, 300);
  const live2 = await live(listing('Tech Park Office Floor', 'Bengaluru', 'Karnataka', 'COMMERCIAL', 2 * CR, 2000, 'blr', { lat: 12.93, lng: 77.69 }));
  await buy(sneha, live2, 200);
  await buy(vikram, live2, 100);

  // 1 FUNDED
  const funded = await live(listing('Lakeview Villa', 'Pune', 'Maharashtra', 'VILLA', CR, 1000, 'pune', { lat: 18.52, lng: 73.85 }));
  await fund(funded);

  // 1 HOLDING
  const holding = await live(listing('Logistics Warehouse', 'Chennai', 'Tamil Nadu', 'WAREHOUSE', CR, 1000, 'chennai', { lat: 13.08, lng: 80.27 }));
  await fund(holding);
  const held = await properties.confirmHolding(admin, await holding.constructor.findById(holding._id));
  await payouts.distributeRent(held._id, { amount: 25000 * 100, month: '2026-11' }, admin._id);

  // 1 SOLD at ₹1.4 Cr (the PS12 worked example)
  const sold = await live(listing('Garden City Apartment', 'Gurugram', 'Haryana', 'APARTMENT', CR, 1000, 'ggn', { lat: 28.45, lng: 77.02 }));
  await fund(sold);
  await properties.confirmHolding(admin, await sold.constructor.findById(sold._id));
  await payouts.executePayout(sold._id, 14000000 * 100, admin._id);

  // 1 PENDING, 1 REJECTED, 1 DRAFT
  await properties.submit(broker, await draft(listing('Highway Plot', 'Jaipur', 'Rajasthan', 'PLOT', CR / 2, 500, 'jaipur', { lat: 26.91, lng: 75.78 })));
  const bad = await properties.submit(broker, await draft(listing('Old Town Shop', 'Lucknow', 'Uttar Pradesh', 'COMMERCIAL', CR / 2, 500, 'lko', { lat: 26.84, lng: 80.94 })));
  await properties.review(admin, bad, false, 'Valuation report is unclear. Please upload a recent one.');
  await draft({ title: 'Hill View Villa (draft)', city: 'Dehradun', type: 'VILLA' });

  console.log('\nSeed complete. Test accounts:');
  console.log('  admin@demo.com    / Admin@123     (ADMIN)');
  console.log('  broker@demo.com   / Broker@123    (BROKER, approved)');
  console.log('  broker2@demo.com  / Broker@123    (BROKER, awaiting approval)');
  console.log('  investor@demo.com / Investor@123  (INVESTOR, also priya@ karan@ sneha@ vikram@ anita@demo.com)');
  console.log('  kyc@demo.com      / Investor@123  (INVESTOR, KYC pending)');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
