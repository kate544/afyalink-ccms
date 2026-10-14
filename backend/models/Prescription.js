// backend/models/Prescription.js
const mongoose = require('mongoose');

const prescriptionSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    doctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    dosage: {
      type: String,
      required: true,
      trim: true,
    },
    // Free-text display label, e.g. "Twice Daily (Morning/Evening)" — kept
    // separate from `times` so the UI can show a human-readable schedule
    // while the cron job works off the machine-readable times array.
    frequency: {
      type: String,
      required: true,
      trim: true,
    },
    // 24-hour "HH:MM" strings, e.g. ["08:00", "20:00"]. The adherence cron
    // job generates one AdherenceLog per entry, per day.
    times: {
      type: [String],
      required: true,
      validate: {
        validator: (arr) =>
          Array.isArray(arr) &&
          arr.length > 0 &&
          arr.every((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)),
        message: 'times must be a non-empty array of "HH:MM" 24-hour strings',
      },
    },
    active: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Prescription', prescriptionSchema);