const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

// Secondary market: an investor offers some of their units to other investors.
const listingSchema = new mongoose.Schema(
  {
    sellerId: { type: ObjectId, ref: 'User', required: true },
    propertyId: { type: ObjectId, ref: 'Property', required: true },
    units: { type: Number, required: true, min: 1 },
    pricePerUnit: { type: Number, required: true, min: 100 }, // paise
    status: { type: String, enum: ['OPEN', 'SOLD', 'CANCELLED'], default: 'OPEN' },
    buyerId: { type: ObjectId, ref: 'User' },
    soldAt: Date,
  },
  { timestamps: true }
);

module.exports = mongoose.model('Listing', listingSchema);
