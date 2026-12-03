// KYC, enquiries, notifications, uploads, public stats
const User = require('../models/User');
const Property = require('../models/Property');
const Holding = require('../models/Holding');
const Investment = require('../models/Investment');
const Enquiry = require('../models/Enquiry');
const Notification = require('../models/Notification');
const { notify, notifyAdmins } = require('../services/notification.service');
const { storeFile } = require('../services/upload.service');
const { PUBLIC_STATUSES } = require('../utils/constants');
const { ok, created, paginate } = require('../utils/http');
const { total } = require('../utils/series');
const ApiError = require('../utils/ApiError');

/** Accepts multipart files (field "documents") or JSON { docs: [{url,name}] }. Dummy data only. */
exports.submitKyc = async (req, res) => {
  if (['PENDING', 'APPROVED'].includes(req.user.kyc.status)) {
    throw ApiError.conflict(`KYC is already ${req.user.kyc.status}`, 'KYC_LOCKED');
  }
  const uploaded = await Promise.all((req.files || []).map(storeFile));
  const docs = [...uploaded, ...(req.valid.body.docs || [])];
  if (!docs.length) throw ApiError.badRequest('Attach at least one document', 'VALIDATION_ERROR');
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $set: { kyc: { status: 'PENDING', docs, reason: '', submittedAt: new Date() } } },
    { new: true }
  );
  await notifyAdmins({ type: 'KYC_PENDING', title: 'KYC awaiting review', body: user.name, link: '/admin/kyc' });
  return created(res, { kyc: user.kyc }, 'KYC submitted');
};

exports.myKyc = async (req, res) => ok(res, { kyc: req.user.kyc });

exports.upload = async (req, res) => {
  if (!req.files?.length) throw ApiError.badRequest('Send files in the "files" field', 'VALIDATION_ERROR');
  const files = [];
  for (const f of req.files) files.push(await storeFile(f));
  return created(res, { files });
};

/* ---------- enquiries ---------- */
const populateEnquiry = [
  { path: 'propertyId', select: 'title city' },
  { path: 'investorId', select: 'name' },
  { path: 'messages.from', select: 'name role' },
];

exports.createEnquiry = async (req, res) => {
  const property = await Property.findById(req.valid.body.propertyId);
  if (!property || !PUBLIC_STATUSES.includes(property.status)) throw ApiError.notFound('Property not found');
  const enquiry = await Enquiry.create({
    propertyId: property._id,
    investorId: req.user._id,
    brokerId: property.brokerId,
    messages: [{ from: req.user._id, text: req.valid.body.message }],
  });
  const payload = { type: 'ENQUIRY', title: 'New enquiry', body: property.title, link: '/broker/enquiries' };
  if (property.brokerId) await notify([{ userId: property.brokerId, ...payload }]);
  else await notifyAdmins(payload);
  return created(res, { enquiry }, 'Enquiry sent');
};

const scope = (user) => {
  if (user.role === 'INVESTOR') return { investorId: user._id };
  if (user.role === 'BROKER') return { brokerId: user._id };
  return {};
};

exports.enquiries = async (req, res) =>
  ok(res, await paginate(Enquiry, scope(req.user), { ...req.valid.query, populate: populateEnquiry }));

async function findEnquiry(req) {
  const enquiry = await Enquiry.findOne({ _id: req.valid.params.id, ...scope(req.user) });
  if (!enquiry) throw ApiError.notFound('Enquiry not found');
  return enquiry;
}

exports.enquiry = async (req, res) => {
  const enquiry = await findEnquiry(req);
  await enquiry.populate(populateEnquiry);
  return ok(res, { enquiry });
};

exports.reply = async (req, res) => {
  const found = await findEnquiry(req);
  if (found.status === 'CLOSED') throw ApiError.conflict('Enquiry is closed', 'ENQUIRY_CLOSED');
  const fromInvestor = req.user.role === 'INVESTOR';
  const enquiry = await Enquiry.findByIdAndUpdate(
    found._id,
    {
      $push: { messages: { from: req.user._id, text: req.valid.body.message, at: new Date() } },
      $set: { status: fromInvestor ? 'OPEN' : 'ANSWERED' },
    },
    { new: true }
  );
  const to = fromInvestor ? enquiry.brokerId : enquiry.investorId;
  await notify([{ userId: to, type: 'ENQUIRY_REPLY', title: 'New reply', body: req.valid.body.message.slice(0, 100), link: fromInvestor ? '/broker/enquiries' : '/investor/enquiries' }]);
  return created(res, { enquiry }, 'Reply sent');
};

exports.closeEnquiry = async (req, res) => {
  const found = await findEnquiry(req);
  const enquiry = await Enquiry.findByIdAndUpdate(found._id, { $set: { status: 'CLOSED' } }, { new: true });
  return ok(res, { enquiry }, 'Enquiry closed');
};

/* ---------- notifications ---------- */
exports.notifications = async (req, res) => {
  const result = await paginate(Notification, { userId: req.user._id }, req.valid.query);
  result.unreadCount = await Notification.countDocuments({ userId: req.user._id, read: false });
  return ok(res, result);
};

exports.markRead = async (req, res) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.valid.params.id, userId: req.user._id },
    { $set: { read: true } },
    { new: true }
  );
  if (!notification) throw ApiError.notFound('Notification not found');
  return ok(res, { notification });
};

exports.markAllRead = async (req, res) => {
  await Notification.updateMany({ userId: req.user._id, read: false }, { $set: { read: true } });
  return ok(res, null, 'All marked as read');
};

/* ---------- landing page ---------- */
exports.publicStats = async (_req, res) => {
  const purchases = await Investment.find({ source: 'PRIMARY', status: { $ne: 'REFUNDED' } })
    .select('originalAmount investorId')
    .lean();
  return ok(res, {
    totalRaised: total(purchases, 'originalAmount'),
    investors: new Set(purchases.map((p) => String(p.investorId))).size,
    liveProperties: await Property.countDocuments({ status: 'LIVE' }),
    soldProperties: await Property.countDocuments({ status: 'SOLD' }),
    holdings: await Holding.countDocuments({ units: { $gt: 0 } }),
    disclaimer: 'This is an academic project. No real money or securities are involved.',
  });
};
