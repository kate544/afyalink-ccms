const express = require('express');
const router = express.Router();
const { protect, requireRole } = require('../middleware/authMiddleware');
const { getMyDoctor, chooseDoctor } = require('../controllers/careTeamController');

router.get('/mine', protect, requireRole('patient'), getMyDoctor);
router.post('/select', protect, requireRole('patient'), chooseDoctor);

module.exports = router;