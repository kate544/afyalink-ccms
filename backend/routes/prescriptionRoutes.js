// backend/routes/prescriptionRoutes.js
const express = require('express');
const router = express.Router();
const { protect, requireRole } = require('../middleware/authMiddleware');
const {
  createPrescription,
  getMyPrescriptions,
  getDoctorPrescriptions,
} = require('../controllers/prescriptionController');

router.post('/', protect, requireRole('doctor'), createPrescription);
router.get('/mine', protect, requireRole('patient'), getMyPrescriptions);
router.get('/', protect, requireRole('doctor'), getDoctorPrescriptions);

module.exports = router;