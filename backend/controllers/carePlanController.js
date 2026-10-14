// backend/controllers/carePlanController.js
const CarePlan = require('../models/CarePlan');
const User = require('../models/User');

// @desc    Doctor writes or updates a patient's care plan
// @route   POST /api/careplans
// @access  Private (doctor only)
const saveCarePlan = async (req, res) => {
  try {
    const { patientId, content } = req.body;

    if (!patientId || !content || !content.trim()) {
      return res.status(400).json({ success: false, error: 'patientId and content are required' });
    }

    const patient = await User.findOne({ _id: patientId, role: 'patient' });
    if (!patient) {
      return res.status(404).json({ success: false, error: 'Patient not found' });
    }

    // A doctor may not overwrite the plan of a patient who is assigned to a
    // DIFFERENT doctor. Unassigned patients (assignedDoctor null) are allowed
    // so the feature still works while doctor-assignment is incomplete.
    if (patient.assignedDoctor && String(patient.assignedDoctor) !== String(req.user._id)) {
      return res.status(403).json({ success: false, error: 'This patient is assigned to a different doctor' });
    }

    const record = await CarePlan.findOneAndUpdate(
      { patient: patient._id },
      { $set: { content: content.trim(), doctor: req.user._id } },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );

    res.status(200).json({ success: true, record });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// @desc    Patient views the care plan their doctor wrote for them
// @route   GET /api/careplans/mine
// @access  Private (patient only)
const getMyCarePlan = async (req, res) => {
  try {
    const record = await CarePlan.findOne({ patient: req.user._id }).populate('doctor', 'name');
    res.json(record); // null when no plan has been written yet
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// @desc    Doctor loads the care plans they have written (so they persist across reloads)
// @route   GET /api/careplans
// @access  Private (doctor only)
const getCarePlansForDoctor = async (req, res) => {
  try {
    const records = await CarePlan.find({ doctor: req.user._id });
    res.json(records);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

module.exports = { saveCarePlan, getMyCarePlan, getCarePlansForDoctor };