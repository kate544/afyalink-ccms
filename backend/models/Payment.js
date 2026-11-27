// models/Payment.js
const mongoose = require('mongoose');

const PaymentSchema = new mongoose.Schema({
  patient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  doctor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  amount: {
    type: Number,
    required: true
  },
  currency: {
    type: String,
    default: 'KES'
  },
  method: {
    type: String,
    enum: ['M-Pesa', 'Paystack', 'Card', 'Cash'],
    required: true
  },
  reference: {
    type: String,
    required: true,
    unique: true
  },
  status: {
    type: String,
    enum: ['Pending', 'Completed', 'Failed', 'Refunded'],
    default: 'Completed'
  },
  description: {
    type: String,
    default: 'Consultation Fee'
  },
  // 🆕 NEW FIELDS FOR PLANS
  planType: {
    type: String,
    enum: ['single', 'monthly'],
    required: true,
    default: 'single'
  },
  subscriptionExpiresAt: {
    type: Date,
    default: null
  },
  isUsed: {
    type: Boolean,
    default: false // Only applies to 'single' plans
  },
  // -------------------------
  paidAt: {
    type: Date,
    default: Date.now
  },
  recordedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Payment', PaymentSchema);