const mongoose = require('mongoose');

// Cached balance, only ever changed by ledger.service inside the same transaction as the ledger row.
// balance = available + held (held = money reserved for pending withdrawals)
const walletSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    balance: { type: Number, default: 0, min: 0 },
    available: { type: Number, default: 0, min: 0 },
    held: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Wallet', walletSchema);
