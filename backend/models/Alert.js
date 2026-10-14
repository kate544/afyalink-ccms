// backend/models/Alert.js
const mongoose = require('mongoose');

const alertSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    // Copied from the patient's assignedDoctor at the moment the SOS is
    // triggered, same pattern as Telemetry/RefillRequest/AdherenceLog, so
    // the doctor's dashboard can query Alert directly without a join.
    doctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    status: {
      type: String,
      enum: ['Active', 'Acknowledged'],
      default: 'Active',
    },
    // Whether the SMS to the clinical team actually went out successfully —
    // surfaced on the doctor dashboard so a failed SMS doesn't silently
    // disappear; the DB record is the source of truth even if the SMS fails.
    smsDispatched: {
      type: Boolean,
      default: false,
    },
    acknowledgedAt: {
      type: Date,
      default: null,
    },
    acknowledgedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Alert', alertSchema);