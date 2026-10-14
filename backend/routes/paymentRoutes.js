// backend/routes/paymentRoutes.js
const express = require('express');
const router = express.Router();
const { protect, requireRole } = require('../middleware/authMiddleware');
const {
  createPayment,
  getPayments,
  getMyPayments
} = require('../controllers/paymentController');

// Patient routes
router.post('/', protect, requireRole('patient'), createPayment);
router.get('/mine', protect, requireRole('patient'), getMyPayments);

// Doctor routes
router.get('/', protect, requireRole('doctor'), getPayments);

module.exports = router;