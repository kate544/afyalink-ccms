// backend/controllers/careTeamController.js
//
// "My Care Team": lets a patient see which doctor they are assigned to and,
// if they have none, choose one.
const mongoose = require('mongoose');
const User = require('../models/User');
const Telemetry = require('../models/Telemetry');

// Only the fields a patient should see. No email, phone or password data.
const publicDoctor = (d) => (d ? { _id: d._id, name: d.name, specialty: d.specialty || null } : null);

// @desc    The doctor this patient is assigned to (or null)
// @route   GET /api/care-team/mine
// @access  Private (patient only)
const getMyDoctor = async (req, res) => {
  try {
    const me = await User.findById(req.user._id).select('assignedDoctor').populate('assignedDoctor', 'name specialty');
    res.json({ doctor: publicDoctor(me && me.assignedDoctor) });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// @desc    A patient with no doctor chooses one
// @route   POST /api/care-team/select
// @access  Private (patient only)
const chooseDoctor = async (req, res) => {
  try {
    const { doctorId } = req.body;
    if (!doctorId || !mongoose.isValidObjectId(doctorId)) {
      return res.status(400).json({ success: false, error: 'Please choose a doctor from the list.' });
    }

    const doctor = await User.findOne({ _id: doctorId, role: 'doctor' }).select('name specialty');
    if (!doctor) {
      return res.status(404).json({ success: false, error: 'That doctor could not be found.' });
    }

    // Atomic: the filter only matches while the patient still has no doctor, so two
    // quick requests (or a crafted one) can never overwrite an existing assignment.
    // Changing an existing doctor is left to the administrator.
    const result = await User.updateOne(
      { _id: req.user._id, assignedDoctor: null },
      { $set: { assignedDoctor: doctor._id } }
    );
    if (!result.modifiedCount) {
      return res.status(409).json({
        success: false,
        error: 'You already have an assigned doctor. Ask the administrator if you need to change it.',
      });
    }

    // Readings logged before a doctor was chosen were saved with no doctor, so no clinician
    // could see them. Hand them to the newly chosen doctor. Never block the choice on this.
    try {
      await Telemetry.updateMany({ patient: req.user._id, doctor: null }, { $set: { doctor: doctor._id } });
    } catch (backfillError) {
      console.error('Could not forward earlier readings:', backfillError.message);
    }

    res.json({ success: true, doctor: publicDoctor(doctor) });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

module.exports = { getMyDoctor, chooseDoctor };