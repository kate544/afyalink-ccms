// backend/routes/carePlanRoutes.js
const express = require('express');
const router = express.Router();
const { protect, requireRole } = require('../middleware/authMiddleware');
const { saveCarePlan, getMyCarePlan, getCarePlansForDoctor } = require('../controllers/carePlanController');

router.post('/', protect, requireRole('doctor'), saveCarePlan);
router.get('/', protect, requireRole('doctor'), getCarePlansForDoctor);
router.get('/mine', protect, requireRole('patient'), getMyCarePlan);

module.exports = router;