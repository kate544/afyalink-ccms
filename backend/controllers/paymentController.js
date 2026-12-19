const Payment = require('../models/Payment');
const User = require('../models/User');

const STANDARD_FEE = Number(process.env.CONSULTATION_FEE_STANDARD) || 500;
const PREMIUM_FEE = Number(process.env.CONSULTATION_FEE_PREMIUM) || 1000;

// @desc    Record a new payment
// @route   POST /api/payments
// @access  Private (patient only)
const createPayment = async (req, res) => {
  try {
    const { method, reference, planType } = req.body;

    console.log('📝 Creating payment record');
    console.log('👤 Patient:', req.user?._id);
    console.log('💳 Method:', method);
    console.log('🔑 Reference:', reference);
    console.log('📦 Plan Type:', planType);

    if (!req.user) {
      return res.status(401).json({ success: false, error: 'Not authorized' });
    }

    if (!method || !reference || !planType) {
      console.log('❌ Missing required fields');
      return res.status(400).json({
        success: false,
        error: 'Method, reference, and planType are required'
      });
    }

    const existingPayment = await Payment.findOne({ reference });
    if (existingPayment) {
      console.log('⚠️ Payment already exists:', reference);
      return res.status(409).json({
        success: false,
        error: 'Payment with this reference already exists'
      });
    }

    let doctorId = req.user.assignedDoctor;
    if (!doctorId) {
      const doctor = await User.findOne({ role: 'doctor' });
      if (doctor) doctorId = doctor._id;
    }

    let amount = 0;
    let finalDescription = '';
    let subscriptionExpiresAt = null;

    if (planType === 'single') {
      amount = 500;
      finalDescription = 'Single Telehealth Consultation';
    } else if (planType === 'monthly') {
      amount = 1000;
      finalDescription = 'Monthly Premium Care Subscription';
      
      subscriptionExpiresAt = new Date();
      subscriptionExpiresAt.setDate(subscriptionExpiresAt.getDate() + 30);
    } else {
      return res.status(400).json({ success: false, error: 'Invalid plan type' });
    }

    const payment = await Payment.create({
      patient: req.user._id,
      doctor: doctorId || null,
      amount: amount,
      currency: 'KES',
      method: method,
      reference: reference,
      planType: planType,
      subscriptionExpiresAt: subscriptionExpiresAt,
      isUsed: false, // Explicitly set to false for new payments
      description: finalDescription,
      status: 'Completed',
      paidAt: new Date()
    });

    console.log('✅ Payment SAVED to DB:', payment._id);
    res.status(201).json({ success: true, payment });
  } catch (error) {
    console.error('❌ Error recording payment:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// @desc    Doctor checks payment status of a patient
// @route   GET /api/payments/patient/:patientId
// @access  Private (doctor only)
const getPatientPaymentStatus = async (req, res) => {
  try {
    const latestPayment = await Payment.findOne({ 
      patient: req.params.patientId,
      status: 'Completed' 
    }).sort({ paidAt: -1 });

    if (!latestPayment) {
      return res.json({ hasPaid: false, planType: null });
    }

    if (latestPayment.planType === 'monthly') {
      const expiry = latestPayment.subscriptionExpiresAt ? new Date(latestPayment.subscriptionExpiresAt) : null;
      const isActive = expiry ? expiry > new Date() : false;
      return res.json({ hasPaid: isActive, planType: 'monthly', expiresAt: latestPayment.subscriptionExpiresAt });
    }

    if (latestPayment.planType === 'single' || !latestPayment.planType) {
      const hasUsed = latestPayment.isUsed !== undefined ? latestPayment.isUsed : false;
      return res.json({ hasPaid: !hasUsed, planType: 'single' });
    }

    res.json({ hasPaid: false });
  } catch (error) {
    console.error('Error getting payment status:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// @desc    Get all payments (Doctor view)
// @route   GET /api/payments
// @access  Private (doctor only)
const getPayments = async (req, res) => {
  try {
    const payments = await Payment.find()
      .populate('patient', 'name email')
      .populate('doctor', 'name email')
      .sort({ paidAt: -1 });
    res.json(payments);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// @desc    Get patient's payments
// @route   GET /api/payments/mine
// @access  Private (patient only)
const getMyPayments = async (req, res) => {
  try {
    const payments = await Payment.find({ patient: req.user._id }).sort({ paidAt: -1 });
    res.json(payments);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

module.exports = { createPayment, getPatientPaymentStatus, getPayments, getMyPayments };