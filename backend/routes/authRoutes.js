// backend/routes/authRoutes.js
const express = require('express');
const router = express.Router();
const {
  registerUser,
  loginUser,
  login,  // ← Add this
  getDoctors,
  requestOtp,
  verifyOtp
} = require('../controllers/authController');

// Use the new login function
router.post('/login', login);  // ← Change from loginUser to login
// Or keep both for backward compatibility
router.post('/login-old', loginUser);

router.post('/register', registerUser);
router.get('/doctors', getDoctors);
router.post('/request-otp', requestOtp);
router.post('/verify-otp', verifyOtp);

module.exports = router;