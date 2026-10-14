const mongoose = require('mongoose');

const carePlanSchema = new mongoose.Schema(
  {
    // One current care plan per patient. `unique` lets the controller upsert:
    // saving again replaces the text instead of piling up duplicate documents.
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    // The doctor who last wrote/edited the plan, shown to the patient as
    // "Last updated by ...".
    doctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
  },
  // createdAt/updatedAt come from timestamps, so "last updated" is real.
  { timestamps: true }
);

module.exports = mongoose.model('CarePlan', carePlanSchema);