// backend/controllers/alertController.js
const Alert = require('../models/Alert');
const { sendSms } = require('../utils/smsService');

// @desc    Patient triggers an emergency SOS alert
// @route   POST /api/alerts/sos
// @access  Private (patient only)
//
// 🔧 FIX: this previously only sent an SMS and returned — nothing was ever
// written to the database, so there was no way for a doctor's dashboard to
// query "is there an active SOS right now?". The confirm()/alert() on the
// patient's SOS button looked like it worked, but no record existed for the
// doctor side to ever see.
const triggerSosAlert = async (req, res) => {
  try {
    const record = await Alert.create({
      patient: req.user._id,
      doctor: req.user.assignedDoctor, // may be null until doctor-assignment exists
      status: 'Active',
    });

    const testNumber = process.env.ALERT_TEST_DOCTOR_PHONE;
    let smsResult = { skipped: true };

    if (testNumber) {
      const message =
        `🚨 AfyaLink SOS ALERT\n` +
        `Patient: ${req.user.name}\n` +
        `Phone: ${req.user.phoneNumber}\n` +
        `Time: ${new Date().toLocaleString()}\n` +
        `Please check on this patient immediately.`;

      smsResult = await sendSms(testNumber, message);

      record.smsDispatched = !smsResult.error;
      await record.save();
    } else {
      console.warn('⚠️  ALERT_TEST_DOCTOR_PHONE is not set — SOS saved to database but no SMS was sent.');
    }

    res.status(201).json({ success: true, record, smsDispatched: record.smsDispatched, smsDetail: smsResult });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// @desc    Doctor views SOS alerts for their patients, optional ?status= filter
// @route   GET /api/alerts
// @access  Private (doctor only)
//
// 🆕 This route didn't exist at all before — the doctor dashboard had no way
// to ask the backend for SOS alerts, so it was falling back to deriving a
// fake "Active SOS" count from stale telemetry's hasSos flag instead.
const getAlertsForDoctor = async (req, res) => {
  try {
    const { status } = req.query;
    const query = { doctor: req.user._id };
    if (status) query.status = status;

    const records = await Alert.find(query)
      .populate('patient', 'name email phoneNumber')
      .sort({ createdAt: -1 });

    res.json(records);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// @desc    Doctor acknowledges an SOS alert
// @route   POST /api/alerts/:id/acknowledge
// @access  Private (doctor only)
//
// 🆕 Matches the documented behavior: "Acknowledge button marks response
// with timestamp, status changes '🚨 SOS Flagged' → '✅ Doctor Responded'".
const acknowledgeAlert = async (req, res) => {
  try {
    const record = await Alert.findOne({ _id: req.params.id, doctor: req.user._id });
    if (!record) {
      return res.status(404).json({ success: false, error: 'Alert not found' });
    }

    record.status = 'Acknowledged';
    record.acknowledgedAt = new Date();
    record.acknowledgedBy = req.user._id;
    await record.save();

    res.json({ success: true, record });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

module.exports = { triggerSosAlert, getAlertsForDoctor, acknowledgeAlert };