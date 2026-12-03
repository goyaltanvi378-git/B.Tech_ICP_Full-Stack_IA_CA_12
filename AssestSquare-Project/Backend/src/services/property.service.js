const Property = require('../models/Property');
const Investment = require('../models/Investment');
const Holding = require('../models/Holding');
const ledger = require('./ledger.service');
const { notify, notifyAdmins, emailUsers } = require('./notification.service');
const { audit } = require('./audit.service');
const { assertTransition } = require('../utils/stateMachine');
const { withTransaction } = require('../utils/transaction');
const { MIN_IMAGES_TO_SUBMIT } = require('../utils/constants');
const ApiError = require('../utils/ApiError');

const LOCKED_AFTER_LIVE = ['LIVE', 'FUNDED', 'HOLDING', 'SOLD', 'CANCELLED'];
const EDITABLE_AFTER_LIVE = ['description', 'images'];

const isOwner = (user, property) => String(property.brokerId?._id || property.brokerId) === String(user._id);

function assertCanManage(user, property) {
  if (user.role === 'ADMIN') return;
  if (user.role === 'BROKER' && isOwner(user, property)) return;
  throw ApiError.forbidden('You can only manage your own properties');
}

/** unitPrice = valuation / totalUnits and must be a whole number of rupees */
function applyPricing(data) {
  const { valuation, totalUnits } = data;
  if (!valuation || !totalUnits) {
    data.unitPrice = undefined;
    return;
  }
  if (valuation % totalUnits !== 0 || (valuation / totalUnits) % 100 !== 0) {
    throw ApiError.badRequest(
      'Choose total units so that the price per unit is a whole rupee',
      'VALIDATION_ERROR',
      [{ field: 'totalUnits', message: 'valuation / totalUnits must be a whole rupee amount' }]
    );
  }
  data.unitPrice = valuation / totalUnits;
}

function checkUnitLimits(p) {
  if (p.totalUnits && p.minUnits > p.totalUnits) {
    throw ApiError.badRequest('minUnits cannot exceed totalUnits', 'VALIDATION_ERROR');
  }
  if (p.maxUnitsPerInvestor && p.maxUnitsPerInvestor < p.minUnits) {
    throw ApiError.badRequest('maxUnitsPerInvestor cannot be below minUnits', 'VALIDATION_ERROR');
  }
}

async function createProperty(user, data) {
  const doc = { ...data };
  applyPricing(doc);
  checkUnitLimits({ ...doc, minUnits: doc.minUnits || 1 });
  doc.brokerId = user.role === 'BROKER' ? user._id : doc.brokerId;
  doc.createdBy = user._id;
  doc.status = 'DRAFT';
  return Property.create(doc);
}

async function updateProperty(user, property, data) {
  assertCanManage(user, property);
  const changes = { ...data };

  if (LOCKED_AFTER_LIVE.includes(property.status)) {
    const blocked = Object.keys(changes).filter((k) => !EDITABLE_AFTER_LIVE.includes(k));
    if (user.role !== 'ADMIN' || blocked.length) {
      throw ApiError.forbidden(
        'After a property is LIVE only an admin can change it, and only description and images. ' +
          'Valuation, units and unit price are locked.',
        'FIELDS_LOCKED'
      );
    }
  } else {
    if (user.role !== 'ADMIN') delete changes.brokerId;
    const merged = { ...property.toObject(), ...changes };
    applyPricing(merged);
    checkUnitLimits(merged);
    changes.unitPrice = merged.unitPrice;
    // A submitted listing must stay complete while it waits for approval
    if (property.status === 'PENDING_APPROVAL') assertComplete(merged);
  }

  // Filter on the old status so an edit cannot slip in while the status changes
  const updated = await Property.findOneAndUpdate(
    { _id: property._id, status: property.status },
    { $set: changes },
    { new: true, runValidators: true }
  );
  if (!updated) throw ApiError.conflict('Property changed, please reload', 'STALE_STATE');
  return updated;
}

function assertComplete(p) {
  const required = [
    'title', 'description', 'type', 'address', 'city', 'areaSqft', 'valuation', 'totalUnits',
    'unitPrice', 'minUnits', 'expectedAppreciationPct', 'rentalYieldPct', 'holdingPeriodMonths',
  ];
  const missing = required
    .filter((f) => p[f] === undefined || p[f] === null || p[f] === '')
    .map((field) => ({ field, message: `${field} is required` }));
  if ((p.images?.length || 0) < MIN_IMAGES_TO_SUBMIT) {
    missing.push({ field: 'images', message: `At least ${MIN_IMAGES_TO_SUBMIT} images are required` });
  }
  if (missing.length) throw ApiError.badRequest('Listing is incomplete', 'VALIDATION_ERROR', missing);
}

async function moveStatus(property, to, set = {}, session = null) {
  assertTransition(property.status, to);
  const updated = await Property.findOneAndUpdate(
    { _id: property._id, status: property.status },
    { $set: { status: to, ...set } },
    { new: true, session }
  );
  if (!updated) throw ApiError.conflict('Property changed, please reload', 'STALE_STATE');
  return updated;
}

async function submit(user, property) {
  assertCanManage(user, property);
  assertTransition(property.status, 'PENDING_APPROVAL');
  assertComplete(property);
  const updated = await moveStatus(property, 'PENDING_APPROVAL', { rejectionReason: '' });
  await notifyAdmins({
    type: 'APPROVAL_PENDING',
    title: 'Property awaiting approval',
    body: updated.title,
    link: '/admin/properties',
  });
  return updated;
}

async function review(admin, property, approve, reason) {
  const to = approve ? 'LIVE' : 'REJECTED';
  const updated = await moveStatus(
    property,
    to,
    approve ? { liveAt: new Date(), approvedBy: admin._id, rejectionReason: '' } : { rejectionReason: reason }
  );
  await notify([
    {
      userId: updated.brokerId,
      type: approve ? 'PROPERTY_APPROVED' : 'PROPERTY_REJECTED',
      title: approve ? 'Property approved' : 'Property rejected',
      body: approve ? `${updated.title} is now LIVE.` : `${updated.title}: ${reason}`,
      link: `/broker/properties/${updated._id}`,
    },
  ]);
  emailUsers([updated.brokerId].filter(Boolean), `Property ${to}`, `${updated.title} is now ${to}.`);
  await audit(admin._id, approve ? 'PROPERTY_APPROVED' : 'PROPERTY_REJECTED', 'Property', updated._id, { reason });
  return updated;
}

const confirmHolding = async (admin, property) => {
  const updated = await moveStatus(property, 'HOLDING', { holdingAt: new Date() });
  await audit(admin._id, 'PROPERTY_HOLDING', 'Property', updated._id);
  return updated;
};

/** LIVE -> CANCELLED with a full refund to every investor, all in one transaction */
async function cancel(admin, propertyId, reason) {
  return withTransaction(async (session) => {
    const property = await Property.findById(propertyId).session(session);
    if (!property) throw ApiError.notFound('Property not found');
    const updated = await moveStatus(
      property,
      'CANCELLED',
      { cancellationReason: reason, unitsSold: 0, fundingPct: 0 },
      session
    );

    const investments = await Investment.find({ propertyId, status: 'ACTIVE' }).session(session);
    for (const inv of investments) {
      await ledger.post(
        {
          userId: inv.investorId,
          type: 'REFUND',
          direction: 'CREDIT',
          amount: inv.amount,
          ref: { type: 'Investment', id: inv._id },
          description: `Refund: ${property.title} cancelled`,
        },
        session
      );
      await Investment.updateOne({ _id: inv._id }, { $set: { status: 'REFUNDED' } }, { session });
    }
    await Holding.updateMany({ propertyId }, { $set: { units: 0, invested: 0 } }, { session });

    const investorIds = [...new Set(investments.map((i) => String(i.investorId)))];
    await notify(
      [...investorIds, property.brokerId].filter(Boolean).map((userId) => ({
        userId,
        type: 'PROPERTY_CANCELLED',
        title: 'Property cancelled',
        body: `${property.title} was cancelled. Investments are refunded in full.`,
        link: `/properties/${property._id}`,
      })),
      session
    );
    await audit(admin._id, 'PROPERTY_CANCELLED', 'Property', property._id, { reason }, session);
    return updated;
  });
}

async function remove(user, property) {
  assertCanManage(user, property);
  if (!['DRAFT', 'REJECTED'].includes(property.status)) {
    throw ApiError.conflict('Only DRAFT or REJECTED properties can be deleted', 'DELETE_NOT_ALLOWED');
  }
  const { deletedCount } = await Property.deleteOne({ _id: property._id, status: property.status });
  if (!deletedCount) throw ApiError.conflict('Property changed, please reload', 'STALE_STATE');
}

module.exports = {
  isOwner,
  assertCanManage,
  createProperty,
  updateProperty,
  submit,
  review,
  confirmHolding,
  cancel,
  remove,
};
