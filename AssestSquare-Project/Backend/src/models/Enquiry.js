const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const enquirySchema = new mongoose.Schema(
  {
    propertyId: { type: ObjectId, ref: 'Property', required: true },
    investorId: { type: ObjectId, ref: 'User', required: true, index: true },
    brokerId: { type: ObjectId, ref: 'User', index: true },
    messages: [{ from: { type: ObjectId, ref: 'User' }, text: String, at: { type: Date, default: Date.now } }],
    status: { type: String, enum: ['OPEN', 'ANSWERED', 'CLOSED'], default: 'OPEN' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Enquiry', enquirySchema);
