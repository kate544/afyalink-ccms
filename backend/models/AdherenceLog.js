// backend/models/AdherenceLog.js
const mongoose = require('mongoose');

const adherenceLogSchema = new mongoose.Schema(
  {
    prescription: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Prescription',
      required: true,
    },
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    // Copied from the prescription at log-creation time so the doctor's
    // dashboard can query AdherenceLog directly without an extra join,
    // the same pattern already used on Telemetry and RefillRequest.
    doctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    scheduledFor: {
      type: Date,
      required: true,
    },
    takenAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['Pending', 'Taken', 'Missed'],
      default: 'Pending',
    },
    // Set once a reminder SMS has gone out for this specific dose, so the
    // cron job never sends the same reminder twice.
    reminderSentAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

// One log per prescription per scheduled slot. The cron job upserts on this
// pair, so a restart or an overlapping run can never create duplicate rows
// for the same dose.
adherenceLogSchema.index({ prescription: 1, scheduledFor: 1 }, { unique: true });

module.exports = mongoose.model('AdherenceLog', adherenceLogSchema);