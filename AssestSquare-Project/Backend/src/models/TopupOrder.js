const mongoose = require('mongoose');

// Server-side record of a gateway order, so the credited amount never comes from the client.
const topupOrderSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    orderId: { type: String, required: true, unique: true },
    amount: { type: Number, required: true },
    mode: { type: String, enum: ['mock', 'razorpay'], required: true },
    status: { type: String, enum: ['CREATED', 'PAID'], default: 'CREATED' },
    paymentId: String,
  },
  { timestamps: true }
);

module.exports = mongoose.model('TopupOrder', topupOrderSchema);
