const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

// One document per purchase (history).
const investmentSchema = new mongoose.Schema(
  {
    investorId: { type: ObjectId, ref: 'User', required: true },
    propertyId: { type: ObjectId, ref: 'Property', required: true, index: true },
    units: { type: Number, required: true, min: 0 }, // units still held from this purchase
    amount: { type: Number, required: true, min: 0 }, // cost of those units (paise)
    originalUnits: { type: Number, required: true },
    originalAmount: { type: Number, required: true },
    status: { type: String, enum: ['ACTIVE', 'EXITED', 'REFUNDED'], default: 'ACTIVE' },
    source: { type: String, enum: ['PRIMARY', 'SECONDARY'], default: 'PRIMARY' },
    payoutAmount: { type: Number, default: 0 },
    idempotencyKey: String,
  },
  { timestamps: true }
);

investmentSchema.index({ investorId: 1, propertyId: 1 });
investmentSchema.index(
  { investorId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

module.exports = mongoose.model('Investment', investmentSchema);
