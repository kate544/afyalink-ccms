// backend/controllers/refillController.js
const RefillRequest = require('../models/RefillRequest');

// @desc    Patient submits a refill request
// @route   POST /api/refills
// @access  Private (patient only)
const createRefill = async (req, res) => {
  try {
    // 🆕 `prescription` is optional — the frontend now sends the real
    // Prescription _id when the request originates from an actual
    // prescription record, so refills finally link back to something real
    // in the database instead of just a free-text medication name.
    const { prescription, medication, dosage, quantity, notes } = req.body;

    if (!medication || !dosage) {
      return res.status(400).json({ success: false, error: 'medication and dosage are required' });
    }

    // Prevent duplicate pending requests for the same medication
    const alreadyPending = await RefillRequest.findOne({
      patient: req.user._id,
      medication: new RegExp(`^${medication}$`, 'i'),
      status: 'Pending',
    });

    if (alreadyPending) {
      return res.status(409).json({
        success: false,
        error: `A pending refill request for ${medication} already exists`,
      });
    }

    const record = await RefillRequest.create({
      patient: req.user._id,
      doctor: req.user.assignedDoctor, // may be null until doctor-assignment exists
      prescription: prescription || null, // 🆕
      medication,
      dosage,
      quantity,
      notes,
    });

    res.status(201).json({ success: true, record });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// @desc    Doctor views their patients' refill requests, optional ?status= filter
// @route   GET /api/refills
// @access  Private (doctor only)
const getRefillsForDoctor = async (req, res) => {
  try {
    const { status } = req.query;
    const query = { doctor: req.user._id };
    if (status) query.status = status;

    const records = await RefillRequest.find(query)
      .populate('patient', 'name email')
      .sort({ createdAt: -1 });

    res.json(records);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// @desc    Patient views their own refill history (pending + resolved)
// @route   GET /api/refills/mine
// @access  Private (patient only)
const getMyRefills = async (req, res) => {
  try {
    const records = await RefillRequest.find({ patient: req.user._id }).sort({ createdAt: -1 });
    res.json(records);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// @desc    Doctor approves or declines a refill request
// @route   POST /api/refills/:id/resolve
// @access  Private (doctor only)
const resolveRefill = async (req, res) => {
  try {
    const { action } = req.body; // 'approve' | 'decline'
    if (!['approve', 'decline'].includes(action)) {
      return res.status(400).json({ success: false, error: "action must be 'approve' or 'decline'" });
    }

    const record = await RefillRequest.findOne({ _id: req.params.id, doctor: req.user._id });
    if (!record) {
      return res.status(404).json({ success: false, error: 'Refill request not found' });
    }

    record.status = action === 'approve' ? 'Approved' : 'Declined';
    record.resolvedOn = new Date();
    record.resolvedBy = req.user._id;
    await record.save();

    res.json({ success: true, record });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

module.exports = { createRefill, getRefillsForDoctor, getMyRefills, resolveRefill };