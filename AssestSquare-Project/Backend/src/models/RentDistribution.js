const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const rentSchema = new mongoose.Schema(
  {
    propertyId: { type: ObjectId, ref: 'Property', required: true },
    month: { type: String, required: true }, // YYYY-MM
    amount: { type: Number, required: true },
    items: [{ _id: false, investorId: { type: ObjectId, ref: 'User' }, units: Number, amount: Number }],
    executedBy: { type: ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

rentSchema.index({ propertyId: 1, month: 1 }, { unique: true });

module.exports = mongoose.model('RentDistribution', rentSchema);
