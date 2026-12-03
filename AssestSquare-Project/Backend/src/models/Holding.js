const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

// One document per (investor, property): the current position, kept in sync inside transactions.
const holdingSchema = new mongoose.Schema(
  {
    investorId: { type: ObjectId, ref: 'User', required: true },
    propertyId: { type: ObjectId, ref: 'Property', required: true, index: true },
    units: { type: Number, default: 0, min: 0 }, // currently owned
    invested: { type: Number, default: 0 }, // cost of currently owned units
    exitedUnits: { type: Number, default: 0 },
    exitedCost: { type: Number, default: 0 }, // cost of units sold / paid out
    payoutReceived: { type: Number, default: 0 }, // property sale payouts
    tradeProceeds: { type: Number, default: 0 }, // secondary market sales
    rentReceived: { type: Number, default: 0 },
  },
  { timestamps: true }
);

holdingSchema.index({ investorId: 1, propertyId: 1 }, { unique: true });

module.exports = mongoose.model('Holding', holdingSchema);
