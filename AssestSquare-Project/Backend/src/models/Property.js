const mongoose = require('mongoose');
const { PROPERTY_STATUS, PROPERTY_TYPES } = require('../utils/constants');
const { pct } = require('../utils/money');

const fileSchema = new mongoose.Schema({ url: String, publicId: String, name: String }, { _id: false });

const propertySchema = new mongoose.Schema(
  {
    // Only title is required so a draft can be saved at any wizard step.
    title: { type: String, required: true, trim: true },
    description: String,
    type: { type: String, enum: PROPERTY_TYPES },
    address: String,
    city: { type: String, trim: true, index: true },
    state: String,
    pincode: String,
    geo: { lat: Number, lng: Number },
    areaSqft: Number,
    images: { type: [fileSchema], default: [] },
    documents: { type: [fileSchema], default: [] },
    valuation: Number, // paise
    totalUnits: Number,
    unitPrice: Number, // paise = valuation / totalUnits
    minUnits: { type: Number, default: 1 },
    maxUnitsPerInvestor: Number,
    unitsSold: { type: Number, default: 0, min: 0 },
    fundingPct: { type: Number, default: 0 },
    expectedAppreciationPct: Number,
    rentalYieldPct: Number,
    holdingPeriodMonths: Number,
    status: { type: String, enum: Object.values(PROPERTY_STATUS), default: 'DRAFT', index: true },
    rejectionReason: String,
    cancellationReason: String,
    brokerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    salePrice: Number,
    soldAt: Date,
    fundedAt: Date,
    liveAt: Date,
    holdingAt: Date,
    commissionAmount: Number,
  },
  { timestamps: true }
);

propertySchema.methods.toView = function toView() {
  const p = this.toObject();
  delete p.__v;
  p.fundingPct = pct(p.unitsSold, p.totalUnits);
  p.availableUnits = Math.max((p.totalUnits || 0) - p.unitsSold, 0);
  return p;
};

module.exports = mongoose.model('Property', propertySchema);
