// backend/routes/adherenceRoutes.js
const express = require('express');
const router = express.Router();
const { protect, requireRole } = require('../middleware/authMiddleware');
const { getMyAdherence, markTaken, getDoctorAdherence } = require('../controllers/adherenceController');

router.get('/mine', protect, requireRole('patient'), getMyAdherence);
router.post('/:id/taken', protect, requireRole('patient'), markTaken);
router.get('/', protect, requireRole('doctor'), getDoctorAdherence);

module.exports = router;