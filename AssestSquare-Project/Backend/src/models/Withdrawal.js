const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const withdrawalSchema = new mongoose.Schema(
  {
    userId: { type: ObjectId, ref: 'User', required: true, index: true },
    amount: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED'], default: 'PENDING' },
    bankDetails: { accountName: String, accountNumber: String, ifsc: String }, // dummy data only
    reason: String,
    processedBy: { type: ObjectId, ref: 'User' },
    processedAt: Date,
  },
  { timestamps: true }
);

module.exports = mongoose.model('Withdrawal', withdrawalSchema);
