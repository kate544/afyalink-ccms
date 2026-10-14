// backend/controllers/paymentController.js
const Payment = require('../models/Payment');
const User = require('../models/User');

// @desc    Record a new payment
// @route   POST /api/payments
// @access  Private (patient only)
const createPayment = async (req, res) => {
  try {
    const { amount, method, reference, description } = req.body;

    console.log('📝 Creating payment record');
    console.log('👤 Patient:', req.user?._id);
    console.log('👤 Patient Email:', req.user?.email);
    console.log('💰 Amount:', amount);
    console.log('💳 Method:', method);
    console.log('🔑 Reference:', reference);

    // Check if user is authenticated
    if (!req.user) {
      console.log('❌ No user found');
      return res.status(401).json({
        success: false,
        error: 'Not authorized'
      });
    }

    // Validate required fields
    if (!amount || !method || !reference) {
      console.log('❌ Missing required fields');
      return res.status(400).json({
        success: false,
        error: 'Amount, method, and reference are required'
      });
    }

    // Check if payment already exists (prevent duplicates)
    const existingPayment = await Payment.findOne({ reference });
    if (existingPayment) {
      console.log('⚠️ Payment already exists:', reference);
      return res.status(409).json({
        success: false,
        error: 'Payment with this reference already exists'
      });
    }

    // Find a doctor to assign
    let doctorId = req.user.assignedDoctor;
    if (!doctorId) {
      const doctor = await User.findOne({ role: 'doctor' });
      if (doctor) {
        doctorId = doctor._id;
        console.log('✅ Found doctor:', doctor.email);
      }
    }

    const payment = await Payment.create({
      patient: req.user._id,
      doctor: doctorId || null,
      amount: amount,
      currency: 'KES',
      method: method,
      reference: reference,
      description: description || 'Consultation Fee',
      status: 'Completed',
      paidAt: new Date(),
      recordedAt: new Date()
    });

    console.log('✅ Payment recorded:', payment._id);
    console.log('📊 Payment:', JSON.stringify(payment, null, 2));

    res.status(201).json({ success: true, payment });
  } catch (error) {
    console.error('❌ Error recording payment:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// @desc    Get all payments (Doctor view)
// @route   GET /api/payments
// @access  Private (doctor only)
const getPayments = async (req, res) => {
  try {
    console.log('🔍 Doctor fetching payments:', req.user?._id);

    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Not authorized'
      });
    }

    const payments = await Payment.find()
      .populate('patient', 'name email')
      .populate('doctor', 'name email')
      .sort({ paidAt: -1 });

    console.log(`📊 Found ${payments.length} payments`);
    res.json(payments);
  } catch (error) {
    console.error('❌ Error fetching payments:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// @desc    Get patient's payments
// @route   GET /api/payments/mine
// @access  Private (patient only)
const getMyPayments = async (req, res) => {
  try {
    console.log('👤 Patient fetching their payments:', req.user?._id);

    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Not authorized'
      });
    }

    const payments = await Payment.find({ patient: req.user._id })
      .sort({ paidAt: -1 });

    console.log(`📊 Found ${payments.length} payments for patient`);
    res.json(payments);
  } catch (error) {
    console.error('❌ Error fetching patient payments:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

module.exports = { createPayment, getPayments, getMyPayments };