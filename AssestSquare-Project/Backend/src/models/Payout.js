const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const payoutSchema = new mongoose.Schema(
  {
    propertyId: { type: ObjectId, ref: 'Property', required: true, unique: true }, // one sale per property
    salePrice: Number,
    platformFeePct: Number,
    platformFee: Number,
    distributable: Number,
    items: [{ _id: false, investorId: { type: ObjectId, ref: 'User' }, units: Number, amount: Number }],
    executedBy: { type: ObjectId, ref: 'User' },
    executedAt: Date,
  },
  { timestamps: true }
);

module.exports = mongoose.model('Payout', payoutSchema);
