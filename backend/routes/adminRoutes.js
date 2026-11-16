const express = require('express');
const router = express.Router();
const { protect, requireRole } = require('../middleware/authMiddleware');
const { getAllUsers, getAllPayments, deleteUser } = require('../controllers/adminController'); // 🆕 Import getAllPayments

// Apply protect + requireRole to ALL routes in this file
router.use(protect, requireRole('admin'));

router.get('/users', getAllUsers);
router.get('/payments', getAllPayments); // 🆕 Add this route
router.delete('/users/:id', deleteUser);

module.exports = router;