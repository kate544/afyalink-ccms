// backend/controllers/prescriptionController.js
const Prescription = require('../models/Prescription');
const User = require('../models/User');

// @desc    Doctor creates a prescription for one of their patients
// @route   POST /api/prescriptions
// @access  Private (doctor only)
const createPrescription = async (req, res) => {
  try {
    const { patientId, name, dosage, frequency, times } = req.body;

    if (!patientId || !name || !dosage || !frequency || !Array.isArray(times) || times.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'patientId, name, dosage, frequency and a non-empty times array are required',
      });
    }

    const patient = await User.findOne({ _id: patientId, role: 'patient' });
    if (!patient) {
      return res.status(404).json({ success: false, error: 'Patient not found' });
    }

    const record = await Prescription.create({
      patient: patient._id,
      doctor: req.user._id,
      name,
      dosage,
      frequency,
      times,
    });

    res.status(201).json({ success: true, record });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// @desc    Patient views their own active prescriptions
// @route   GET /api/prescriptions/mine
// @access  Private (patient only)
const getMyPrescriptions = async (req, res) => {
  try {
    const records = await Prescription.find({ patient: req.user._id, active: true }).sort({ createdAt: -1 });
    res.json(records);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// @desc    Doctor views prescriptions they've written, optional ?patientId filter
// @route   GET /api/prescriptions
// @access  Private (doctor only)
const getDoctorPrescriptions = async (req, res) => {
  try {
    const { patientId } = req.query;
    const query = { doctor: req.user._id };
    if (patientId) query.patient = patientId;

    const records = await Prescription.find(query)
      .populate('patient', 'name email')
      .sort({ createdAt: -1 });

    res.json(records);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

module.exports = { createPrescription, getMyPrescriptions, getDoctorPrescriptions };