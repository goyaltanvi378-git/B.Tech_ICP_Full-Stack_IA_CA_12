const mongoose = require('mongoose');
const { TXN_TYPES } = require('../utils/constants');

// Append-only ledger. Rows are never edited or deleted.
const transactionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, // null = platform account
    type: { type: String, enum: TXN_TYPES, required: true },
    direction: { type: String, enum: ['CREDIT', 'DEBIT'], required: true },
    amount: { type: Number, required: true, min: 1 }, // paise, always positive
    balanceAfter: Number,
    status: { type: String, enum: ['SUCCESS'], default: 'SUCCESS' },
    refType: String,
    refId: mongoose.Schema.Types.ObjectId,
    description: String,
    gatewayPaymentId: String,
  },
  { timestamps: true }
);

transactionSchema.index({ userId: 1, createdAt: -1 });
transactionSchema.index(
  { gatewayPaymentId: 1 },
  { unique: true, partialFilterExpression: { gatewayPaymentId: { $type: 'string' } } }
);

const block = () => {
  throw new Error('The ledger is append-only');
};
transactionSchema.pre(['updateOne', 'updateMany', 'findOneAndUpdate', 'findOneAndDelete'], block);
transactionSchema.pre(['deleteOne', 'findOneAndReplace', 'replaceOne'], block);

module.exports = mongoose.model('Transaction', transactionSchema);
