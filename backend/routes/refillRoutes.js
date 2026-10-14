// backend/routes/refillRoutes.js
const express = require('express');
const router = express.Router();
const { protect, requireRole } = require('../middleware/authMiddleware'); // ✅ Using authMiddleware
const {
  createRefill,
  getRefillsForDoctor,
  getMyRefills,
  resolveRefill
} = require('../controllers/refillController');

// Patient routes
router.post('/', protect, requireRole('patient'), createRefill);
router.get('/mine', protect, requireRole('patient'), getMyRefills);

// Doctor routes
router.get('/', protect, requireRole('doctor'), getRefillsForDoctor);
router.post('/:id/resolve', protect, requireRole('doctor'), resolveRefill);

module.exports = router;