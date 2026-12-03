const mongoose = require('mongoose');
const { ROLES, KYC_STATUS } = require('../utils/constants');

const fileSchema = new mongoose.Schema({ url: String, publicId: String, name: String }, { _id: false });

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: Object.values(ROLES), required: true },
    isActive: { type: Boolean, default: true },
    brokerApproved: { type: Boolean, default: false },
    kyc: {
      status: { type: String, enum: KYC_STATUS, default: 'NOT_SUBMITTED' },
      docs: { type: [fileSchema], default: [] },
      reason: String,
      submittedAt: Date,
    },
    tokenVersion: { type: Number, default: 0 }, // bump to invalidate all access tokens
    resetTokenHash: { type: String, select: false },
    resetTokenExpires: { type: Date, select: false },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.passwordHash;
        delete ret.resetTokenHash;
        delete ret.resetTokenExpires;
        delete ret.tokenVersion;
        delete ret.__v;
        return ret;
      },
    },
  }
);

module.exports = mongoose.model('User', userSchema);
