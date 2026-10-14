// backend/routes/telemetryRoutes.js
const express = require('express');
const router = express.Router();
const { protect, requireRole } = require('../middleware/authMiddleware');
const {
  createTelemetry,
  getTelemetryForDoctor,
  getMyTelemetry
} = require('../controllers/telemetryController');

// 🔥 TEMPORARILY REMOVE requireRole('patient') FOR TESTING
router.post('/', protect, createTelemetry);  // ← Removed requireRole('patient')
router.get('/mine', protect, requireRole('patient'), getMyTelemetry);

// Doctor routes
router.get('/', protect, requireRole('doctor'), getTelemetryForDoctor);

module.exports = router;