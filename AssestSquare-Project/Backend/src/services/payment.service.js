// Razorpay TEST mode, or a clearly labelled MOCK gateway (PAYMENT_MODE=mock).
const crypto = require('crypto');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const secret = () => (env.paymentMode === 'razorpay' ? env.razorpay.keySecret : `mock:${env.jwtSecret}`);

const sign = (orderId, paymentId) =>
  crypto.createHmac('sha256', secret()).update(`${orderId}|${paymentId}`).digest('hex');

function verifySignature(orderId, paymentId, signature) {
  const expected = Buffer.from(sign(orderId, paymentId));
  const received = Buffer.from(String(signature));
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
}

async function createGatewayOrder(amount) {
  if (env.paymentMode === 'mock') return `order_mock_${crypto.randomBytes(10).toString('hex')}`;
  const auth = Buffer.from(`${env.razorpay.keyId}:${env.razorpay.keySecret}`).toString('base64');
  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount, currency: 'INR', receipt: `topup_${Date.now()}` }),
  });
  if (!response.ok) throw new ApiError(502, 'GATEWAY_ERROR', 'Payment gateway could not create the order');
  return (await response.json()).id;
}

module.exports = { createGatewayOrder, verifySignature, sign };
