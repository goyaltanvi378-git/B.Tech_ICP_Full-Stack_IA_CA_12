const mongoose = require('mongoose');

const settingsSchema = new mongoose.Schema(
  {
    key: { type: String, unique: true, default: 'global' },
    platformFeePct: Number,
    brokerCommissionPct: Number,
    maxOwnershipPct: Number,
  },
  { timestamps: true }
);

module.exports = mongoose.model('Settings', settingsSchema);
