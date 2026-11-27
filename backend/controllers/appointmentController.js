// backend/controllers/appointmentController.js
const Payment = require('../models/Payment');
const Appointment = require('../models/Appointment');

const bookAppointment = async (req, res) => {
  try {
    const patientId = req.user._id;
    const now = new Date();

    // 1. CHECK FOR ACTIVE MONTHLY SUBSCRIPTION
    const activeSubscription = await Payment.findOne({
      patient: patientId,
      planType: 'monthly',
      status: 'Completed',
      subscriptionExpiresAt: { $gt: now }
    });

    if (activeSubscription) {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const consultationsUsed = await Appointment.countDocuments({
        patient: patientId,
        createdAt: { $gte: thirtyDaysAgo }
      });

      if (consultationsUsed >= 2) {
        return res.status(403).json({
          success: false,
          error: 'You have reached your limit of 2 consultations for this monthly plan. Please buy a Single Consultation (KES 500) to book another.'
        });
      }

      const appointment = await Appointment.create({ ...req.body, patient: patientId });
      return res.status(201).json({ success: true, message: 'Appointment booked using Monthly Plan!', appointment });
    }

    // 2. CHECK FOR UNUSED SINGLE PAYMENT
    const unusedSinglePayment = await Payment.findOne({
      patient: patientId,
      planType: 'single',
      status: 'Completed',
      isUsed: false
    });

    if (unusedSinglePayment) {
      unusedSinglePayment.isUsed = true;
      await unusedSinglePayment.save();

      const appointment = await Appointment.create({ ...req.body, patient: patientId });
      return res.status(201).json({ success: true, message: 'Appointment booked using Single Consultation!', appointment });
    }

    // 3. NO PLAN FOUND
    return res.status(402).json({
      success: false,
      error: 'You do not have an active plan. Please pay KES 500 for a Single Consult or KES 1,000 for a Monthly Plan.'
    });

  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

module.exports = { bookAppointment };