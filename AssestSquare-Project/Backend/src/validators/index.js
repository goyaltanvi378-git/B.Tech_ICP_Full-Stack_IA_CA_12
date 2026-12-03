// All request schemas (Zod). Money fields are INTEGER PAISE.
const { z } = require('zod');
const { PROPERTY_TYPES, PROPERTY_STATUS, ROLES, TXN_TYPES, KYC_STATUS } = require('../utils/constants');

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const text = (max = 200) => z.string().trim().min(1, 'Required').max(max);
const paise = z.number().int('Must be an integer (paise)').positive().max(1e13);
const positiveInt = z.number().int().positive().max(1e9);
const httpUrl = z.string().url().regex(/^https?:\/\//i, 'Must be an http(s) URL');
const file = z.object({ url: httpUrl, publicId: z.string().optional(), name: z.string().max(200).optional() });
const email = z.string().trim().toLowerCase().email('Invalid email');
const phone = z.string().trim().regex(/^\+?\d{10,15}$/, 'Phone must be 10 to 15 digits');
const password = z
  .string()
  .min(8, 'Password needs at least 8 characters')
  .max(72)
  .regex(/\d/, 'Password needs a number')
  .regex(/[^A-Za-z0-9]/, 'Password needs a symbol');

const page = {
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  sort: z.string().optional(),
  search: z.string().trim().max(100).optional(),
};

const propertyFields = {
  title: text(150),
  description: z.string().trim().max(5000),
  type: z.enum(PROPERTY_TYPES),
  address: z.string().trim().max(300),
  city: z.string().trim().max(80),
  state: z.string().trim().max(80),
  pincode: z.string().trim().regex(/^\d{6}$/, 'Pincode must be 6 digits'),
  geo: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
  areaSqft: z.number().positive(),
  images: z.array(file).max(20),
  documents: z.array(file).max(20),
  valuation: paise,
  totalUnits: positiveInt,
  minUnits: positiveInt,
  maxUnitsPerInvestor: positiveInt,
  expectedAppreciationPct: z.number().min(-50).max(100),
  rentalYieldPct: z.number().min(0).max(100),
  holdingPeriodMonths: z.number().int().min(1).max(600),
  brokerId: objectId,
};
const propertyPartial = z.object(propertyFields).partial();

const reason = z.object({ reason: text(500) });
const unitsBody = z.object({ propertyId: objectId, units: positiveInt });

module.exports = {
  idParam: z.object({ id: objectId }),
  userIdParam: z.object({ userId: objectId }),
  propertyIdParam: z.object({ propertyId: objectId }),
  tokenParam: z.object({ token: z.string().min(20).max(200) }),
  pageQuery: z.object(page),

  register: z.object({
    name: text(80),
    email,
    phone,
    password,
    role: z.enum([ROLES.INVESTOR, ROLES.BROKER], {
      errorMap: () => ({ message: 'Role must be INVESTOR or BROKER' }),
    }),
  }),
  login: z.object({ email, password: z.string().min(1) }),
  profile: z
    .object({ name: text(80), phone })
    .partial()
    .refine((d) => Object.keys(d).length > 0, 'Nothing to update'),
  changePassword: z.object({ currentPassword: z.string().min(1), newPassword: password }),
  forgot: z.object({ email }),
  reset: z.object({ password }),

  createProperty: propertyPartial.extend({ title: propertyFields.title }),
  updateProperty: propertyPartial.refine((d) => Object.keys(d).length > 0, 'Nothing to update'),
  marketplaceQuery: z.object({
    ...page,
    city: z.string().trim().max(80).optional(),
    type: z.enum(PROPERTY_TYPES).optional(),
    status: z.enum(Object.values(PROPERTY_STATUS)).optional(),
    brokerId: objectId.optional(),
    minPrice: z.coerce.number().int().nonnegative().optional(),
    maxPrice: z.coerce.number().int().nonnegative().optional(),
    minFunding: z.coerce.number().min(0).max(100).optional(),
    maxFunding: z.coerce.number().min(0).max(100).optional(),
  }),
  calculatorQuery: z
    .object({
      units: z.coerce.number().int().positive().optional(),
      amount: z.coerce.number().int().positive().optional(),
      years: z.coerce.number().min(0).max(50).default(3),
    })
    .refine((d) => d.units || d.amount, 'Send units or amount'),
  reason,
  status: z.object({ status: z.enum(['HOLDING', 'CANCELLED']), reason: z.string().trim().max(500).optional() }),
  sell: z.object({ salePrice: paise }),
  salePriceQuery: z.object({ salePrice: z.coerce.number().int().positive().max(1e13) }),
  rent: z.object({ amount: paise, month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'month must be YYYY-MM') }),

  invest: unitsBody,
  amount: z.object({ amount: paise.min(100, 'Minimum is ₹1') }),
  mockPay: z.object({ orderId: text(100) }),
  verifyTopup: z.object({ orderId: text(100), paymentId: text(100), signature: text(200) }),
  withdraw: z.object({
    amount: paise.min(100),
    bankDetails: z.object({
      accountName: text(80),
      accountNumber: z.string().regex(/^\d{6,18}$/, 'Dummy account number: 6 to 18 digits'),
      ifsc: z.string().trim().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Invalid IFSC format'),
    }),
  }),
  transactionQuery: z.object({
    ...page,
    type: z.enum(TXN_TYPES).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    userId: objectId.optional(),
  }),

  kyc: z.object({ docs: z.array(file).max(5).optional() }),
  kycDecision: z
    .object({ action: z.enum(['approve', 'reject']), reason: z.string().trim().max(500).optional() })
    .refine((d) => d.action === 'approve' || d.reason, { message: 'Rejection needs a reason', path: ['reason'] }),
  kycQuery: z.object({ ...page, status: z.enum(KYC_STATUS).default('PENDING') }),
  usersQuery: z.object({
    ...page,
    role: z.enum(Object.values(ROLES)).optional(),
    isActive: z.enum(['true', 'false']).optional(),
    brokerApproved: z.enum(['true', 'false']).optional(),
  }),
  updateUser: z
    .object({ isActive: z.boolean(), role: z.enum(Object.values(ROLES)), brokerApproved: z.boolean() })
    .partial()
    .refine((d) => Object.keys(d).length > 0, 'Nothing to update'),
  withdrawalQuery: z.object({ ...page, status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional() }),
  withdrawalDecision: z.object({
    action: z.enum(['approve', 'reject']),
    reason: z.string().trim().max(500).optional(),
  }),
  settings: z
    .object({
      platformFeePct: z.number().min(0).max(50),
      brokerCommissionPct: z.number().min(0).max(50),
      maxOwnershipPct: z.number().min(1).max(100),
    })
    .partial()
    .refine((d) => Object.keys(d).length > 0, 'Nothing to update'),

  enquiry: z.object({ propertyId: objectId, message: text(2000) }),
  reply: z.object({ message: text(2000) }),

  listing: z.object({ propertyId: objectId, units: positiveInt, pricePerUnit: paise.min(100) }),
  listingQuery: z.object({ ...page, propertyId: objectId.optional() }),
};
