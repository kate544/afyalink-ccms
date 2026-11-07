const express = require('express');
const router = express.Router();
const { protect, requireRole } = require('../middleware/authMiddleware');
const { getAllUsers, deleteUser } = require('../controllers/adminController');

// Apply protect + requireRole to ALL routes in this file
router.use(protect, requireRole('admin'));

router.get('/users', getAllUsers);
router.delete('/users/:id', deleteUser);

module.exports = router;