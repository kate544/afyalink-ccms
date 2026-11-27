const express = require('express');
const router = express.Router();

// Single import of your auth middleware
const { protect, requireRole } = require('../middleware/authMiddleware');

const {
  createPayment,
  getPayments,
  getMyPayments,
  getPatientPaymentStatus
} = require('../controllers/paymentController');

// Patient routes
router.post('/', protect, requireRole('patient'), createPayment);
router.get('/mine', protect, requireRole('patient'), getMyPayments);

// Doctor routes
router.get('/', protect, requireRole('doctor'), getPayments);

// requireRole('doctor')
router.get('/patient/:patientId', protect, requireRole('doctor'), getPatientPaymentStatus);

module.exports = router;