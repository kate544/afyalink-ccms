// backend/controllers/adherenceController.js
const AdherenceLog = require('../models/AdherenceLog');

const startOfDay = (d = new Date()) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

const endOfDay = (d = new Date()) => {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
};

// @desc    Patient views today's dose checklist
// @route   GET /api/adherence/mine
// @access  Private (patient only)
const getMyAdherence = async (req, res) => {
  try {
    const records = await AdherenceLog.find({
      patient: req.user._id,
      scheduledFor: { $gte: startOfDay(), $lte: endOfDay() },
    })
      .populate('prescription', 'name dosage frequency')
      .sort({ scheduledFor: 1 });

    res.json(records);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// @desc    Patient marks a specific scheduled dose as taken
// @route   POST /api/adherence/:id/taken
// @access  Private (patient only)
const markTaken = async (req, res) => {
  try {
    const record = await AdherenceLog.findOne({ _id: req.params.id, patient: req.user._id });
    if (!record) {
      return res.status(404).json({ success: false, error: 'Dose record not found' });
    }

    record.status = 'Taken';
    record.takenAt = new Date();
    await record.save();

    res.json({ success: true, record });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// @desc    Doctor views today's adherence records for their patients
// @route   GET /api/adherence?status=Missed
// @access  Private (doctor only)
const getDoctorAdherence = async (req, res) => {
  try {
    const { status } = req.query;
    const query = {
      doctor: req.user._id,
      scheduledFor: { $gte: startOfDay(), $lte: endOfDay() },
    };
    if (status) query.status = status;

    const records = await AdherenceLog.find(query)
      .populate('patient', 'name email')
      .populate('prescription', 'name dosage')
      .sort({ scheduledFor: -1 });

    res.json(records);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

module.exports = { getMyAdherence, markTaken, getDoctorAdherence };