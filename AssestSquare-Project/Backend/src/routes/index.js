// Every API route in one readable file.
// Chain: authenticate -> requireRole -> (loadProperty -> requireOwnership) -> validate -> controller
const express = require('express');
const v = require('../validators');
const validate = require('../middlewares/validate');
const upload = require('../middlewares/upload');
const { authenticate, optionalAuth, requireRole, requireApprovedBroker } = require('../middlewares/auth');
const { loadProperty, requireOwnership } = require('../middlewares/property');
const { authLimiter, investLimiter } = require('../middlewares/security');
const { asyncHandler: h, ok } = require('../utils/http');
const ApiError = require('../utils/ApiError');
const env = require('../config/env');

const auth = require('../controllers/auth.controller');
const property = require('../controllers/property.controller');
const investment = require('../controllers/investment.controller');
const wallet = require('../controllers/wallet.controller');
const admin = require('../controllers/admin.controller');
const broker = require('../controllers/broker.controller');
const engage = require('../controllers/engagement.controller');
const market = require('../controllers/market.controller');

const ADMIN = requireRole('ADMIN');
const BROKER = requireRole('BROKER');
const INVESTOR = requireRole('INVESTOR');
const STAFF = requireRole('ADMIN', 'BROKER');

const id = validate({ params: v.idParam });
const paged = validate({ query: v.pageQuery });
const body = (schema) => validate({ body: schema });
const query = (schema) => validate({ query: schema });
/** :id is a valid property, loaded into req.property */
const prop = [id, loadProperty];

// Cookie based endpoints accept requests only from the configured frontend (CSRF protection)
const sameOrigin = (req, _res, next) => {
  const origin = req.headers.origin;
  if (origin && !env.clientUrls.includes(origin)) return next(ApiError.forbidden('Origin not allowed'));
  next();
};

const router = express.Router();

router.get('/health', (_req, res) => ok(res, { status: 'ok', time: new Date().toISOString() }));
router.get('/public/stats', h(engage.publicStats));

/* ---------- auth ---------- */
const a = express.Router();
a.use(authLimiter);
a.post('/register', body(v.register), h(auth.register));
a.post('/login', body(v.login), h(auth.login));
a.post('/refresh', sameOrigin, h(auth.refresh));
a.post('/logout', sameOrigin, h(auth.logout));
a.get('/me', authenticate, h(auth.me));
a.patch('/me', authenticate, body(v.profile), h(auth.updateMe));
a.post('/change-password', authenticate, body(v.changePassword), h(auth.changePassword));
a.post('/forgot-password', body(v.forgot), h(auth.forgotPassword));
a.post('/reset-password/:token', validate({ params: v.tokenParam, body: v.reset }), h(auth.resetPassword));
router.use('/auth', a);

/* ---------- properties ---------- */
const p = express.Router();
const owner = [authenticate, STAFF, requireApprovedBroker, ...prop, requireOwnership];
const adminProp = [authenticate, ADMIN, ...prop];

p.get('/', query(v.marketplaceQuery), h(property.marketplace));
p.get('/:id', optionalAuth, id, h(property.detail));
p.get('/:id/calculator', optionalAuth, id, query(v.calculatorQuery), h(property.calculator));
p.post('/', authenticate, STAFF, requireApprovedBroker, body(v.createProperty), h(property.create));
p.patch('/:id', ...owner, body(v.updateProperty), h(property.update));
p.delete('/:id', ...owner, h(property.remove));
p.post('/:id/submit', ...owner, h(property.submit));
p.post('/:id/approve', ...adminProp, h(property.approve));
p.post('/:id/reject', ...adminProp, body(v.reason), h(property.reject));
p.post('/:id/status', ...adminProp, body(v.status), h(property.changeStatus));
p.get('/:id/payout-preview', ...adminProp, query(v.salePriceQuery), h(property.payoutPreview));
p.post('/:id/sell', ...adminProp, body(v.sell), h(property.sell));
p.get('/:id/payout', ...adminProp, h(property.getPayout));
p.post('/:id/rent', ...adminProp, body(v.rent), h(property.distributeRent));
p.get('/:id/rent', authenticate, STAFF, ...prop, requireOwnership, h(property.listRent));
p.get('/:id/investors', authenticate, STAFF, ...prop, requireOwnership, h(property.investors));
router.use('/properties', p);

/* ---------- broker ---------- */
const b = express.Router();
b.use(authenticate, BROKER);
b.get('/dashboard', h(broker.dashboard));
b.get('/properties', query(v.marketplaceQuery), h(property.brokerList));
b.get('/properties/:id/analytics', ...prop, requireOwnership, h(broker.analytics));
router.use('/broker', b);

/* ---------- investments, portfolio, payouts ---------- */
const i = express.Router();
i.use(investLimiter, authenticate);
i.post('/', INVESTOR, body(v.invest), h(investment.create));
i.post('/preview', INVESTOR, body(v.invest), h(investment.preview));
i.get('/me', INVESTOR, paged, h(investment.mine));
i.get('/property/:propertyId', STAFF, validate({ params: v.propertyIdParam, query: v.pageQuery }), h(investment.byProperty));
router.use('/investments', i);

router.get('/portfolio/summary', authenticate, INVESTOR, h(investment.summary));
router.get('/portfolio/holdings', authenticate, INVESTOR, h(investment.holdings));
router.get('/portfolio/holdings/:propertyId', authenticate, INVESTOR, validate({ params: v.propertyIdParam }), h(investment.holdingDetail));
router.get('/payouts/me', authenticate, INVESTOR, h(investment.myPayouts));
router.get('/payouts', authenticate, ADMIN, paged, h(investment.allPayouts));

/* ---------- wallet & ledger ---------- */
const w = express.Router();
w.use(authenticate);
// Brokers may READ their wallet (commission); only investors move money
w.get('/', requireRole('INVESTOR', 'BROKER'), h(wallet.wallet));
w.post('/topup/order', INVESTOR, body(v.amount), h(wallet.createOrder));
w.post('/topup/mock-pay', INVESTOR, body(v.mockPay), h(wallet.mockPay));
w.post('/topup/verify', INVESTOR, body(v.verifyTopup), h(wallet.verify));
w.post('/withdraw', INVESTOR, body(v.withdraw), h(wallet.withdraw));
w.get('/withdrawals', INVESTOR, paged, h(wallet.myWithdrawals));
router.use('/wallet', w);
router.get('/transactions', authenticate, query(v.transactionQuery), h(wallet.transactions));

/* ---------- KYC & uploads ---------- */
router.post('/kyc', authenticate, INVESTOR, upload.array('documents', 5), body(v.kyc), h(engage.submitKyc));
router.get('/kyc/me', authenticate, INVESTOR, h(engage.myKyc));
router.post('/uploads', authenticate, requireApprovedBroker, upload.array('files', 10), h(engage.upload));

/* ---------- enquiries & notifications ---------- */
router.post('/enquiries', authenticate, INVESTOR, body(v.enquiry), h(engage.createEnquiry));
router.get('/enquiries', authenticate, paged, h(engage.enquiries));
router.get('/enquiries/:id', authenticate, id, h(engage.enquiry));
router.post('/enquiries/:id/reply', authenticate, id, body(v.reply), h(engage.reply));
router.patch('/enquiries/:id/close', authenticate, id, h(engage.closeEnquiry));

router.get('/notifications', authenticate, paged, h(engage.notifications));
router.patch('/notifications/read-all', authenticate, h(engage.markAllRead));
router.patch('/notifications/:id/read', authenticate, id, h(engage.markRead));

/* ---------- secondary market ---------- */
const m = express.Router();
m.use(authenticate, INVESTOR);
m.get('/listings', query(v.listingQuery), h(market.open));
m.get('/listings/mine', paged, h(market.mine));
m.post('/listings', body(v.listing), h(market.create));
m.delete('/listings/:id', id, h(market.cancel));
m.post('/listings/:id/buy', investLimiter, id, h(market.buy));
router.use('/market', m);

/* ---------- admin ---------- */
const ad = express.Router();
ad.use(authenticate, ADMIN);
ad.get('/stats', h(admin.stats));
ad.get('/properties', query(v.marketplaceQuery), h(property.adminList));
ad.get('/users', query(v.usersQuery), h(admin.users));
ad.get('/users/:id', id, h(admin.user));
ad.patch('/users/:id', id, body(v.updateUser), h(admin.updateUser));
ad.get('/kyc', query(v.kycQuery), h(admin.kycQueue));
ad.patch('/kyc/:userId', validate({ params: v.userIdParam, body: v.kycDecision }), h(admin.decideKyc));
ad.get('/withdrawals', query(v.withdrawalQuery), h(admin.withdrawals));
ad.patch('/withdrawals/:id', id, body(v.withdrawalDecision), h(admin.decideWithdrawal));
ad.get('/settings', h(admin.getSettings));
ad.patch('/settings', body(v.settings), h(admin.updateSettings));
ad.get('/audit-logs', paged, h(admin.auditLogs));
router.use('/admin', ad);

module.exports = router;
