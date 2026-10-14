// backend/routes/alertRoutes.js
const express = require('express');
const router = express.Router();
const { protect, requireRole } = require('../middleware/authMiddleware');
const { triggerSosAlert, getAlertsForDoctor, acknowledgeAlert } = require('../controllers/alertController');

router.post('/sos', protect, requireRole('patient'), triggerSosAlert);
// 🆕 These two routes didn't exist before — there was no way for a doctor's
// dashboard to retrieve alerts or acknowledge them.
router.get('/', protect, requireRole('doctor'), getAlertsForDoctor);
router.post('/:id/acknowledge', protect, requireRole('doctor'), acknowledgeAlert);

module.exports = router;