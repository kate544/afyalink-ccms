// backend/models/Telemetry.js
const mongoose = require('mongoose');

const telemetrySchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    doctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    metricType: {
      type: String,
      required: true,
    },
    value: {
      type: Number,
    },
    secondaryValue: {
      type: Number,
    },
    systolic: {
      type: Number,
    },
    diastolic: {
      type: Number,
    },
    peakFlow: {
      type: Number,
    },
    spO2: {
      type: Number,
    },
    bloodGlucose: {
      type: Number,
    },
    mealContext: {
      type: String,
    },
    condition: {
      type: String,
    },
    symptomNotes: {
      type: String,
      trim: true,
    },
    medicationTaken: {
      type: Boolean,
      default: true,
    },
    hasSos: {
      type: Boolean,
      default: false,
    },
    unit: {
      type: String,
      required: true,
      default: 'mmHg',
    },
    recordedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Telemetry', telemetrySchema);