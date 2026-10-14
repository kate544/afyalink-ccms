// backend/controllers/authController.js
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { sendSms } = require('../utils/smsService');

// 🔧 FIX: generateToken now also signs the user's role into the JWT payload.
// Previously only { id } was signed, so any frontend code decoding the token
// to check payload.role always got undefined — that's what was blocking
// patient refill requests client-side with "logged in as unknown".
const generateToken = (id, role) => {
  return jwt.sign({ id, role }, process.env.JWT_SECRET, {
    expiresIn: '30d',
  });
};

const OTP_EXPIRY_MINUTES = 5;

// @desc    Register new user
// @route   POST /api/auth/register
const registerUser = async (req, res) => {
  const { name, email, password, phoneNumber, role, specialty, assignedDoctorId } = req.body;

  try {
    if (!name || !email || !password || !phoneNumber) {
      return res.status(400).json({ message: 'name, email, password, and phoneNumber are all required' });
    }

    const userExists = await User.findOne({ email });
    if (userExists) {
      return res.status(400).json({ message: 'User already exists' });
    }

    const finalRole = role || 'patient';

    let assignedDoctor = null;
    if (finalRole === 'patient' && assignedDoctorId) {
      const doctor = await User.findOne({ _id: assignedDoctorId, role: 'doctor' });
      if (!doctor) {
        return res.status(400).json({ message: 'Selected doctor could not be found' });
      }
      assignedDoctor = doctor._id;
    }

    const user = await User.create({
      name,
      email,
      password,
      phoneNumber,
      role: finalRole,
      specialty: finalRole === 'doctor' ? (specialty || 'Primary Care') : undefined,
      assignedDoctor,
    });

    res.status(201).json({
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      phoneNumber: user.phoneNumber,
      assignedDoctor: user.assignedDoctor,
      token: generateToken(user._id, user.role), // 🔧 role added
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Authenticate user & get token (email + password — used by doctors)
// @route   POST /api/auth/login
const loginUser = async (req, res) => {
  const { email, password } = req.body;

  try {
    const user = await User.findOne({ email }).select('+password');

    if (user && (await user.matchPassword(password))) {
      res.json({
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        phoneNumber: user.phoneNumber,
        assignedDoctor: user.assignedDoctor,
        token: generateToken(user._id, user.role), // 🔧 role added
      });
    } else {
      res.status(401).json({ message: 'Invalid email or password' });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// 🔥 NEW: Login with case-insensitive email search and better error handling
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    console.log('📝 Login attempt:', email);

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: 'Please provide an email and password'
      });
    }

    // 🔥 FIX: Case-insensitive email search
    const user = await User.findOne({
      email: { $regex: new RegExp(`^${email}$`, 'i') }
    }).select('+password');

    console.log('👤 User found:', user ? user.email : 'No user found');

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    // Check if password matches
    const isMatch = await user.matchPassword(password);
    console.log('🔑 Password match:', isMatch);

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    // Send response with token
    res.json({
      success: true,
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      phoneNumber: user.phoneNumber,
      assignedDoctor: user.assignedDoctor,
      token: generateToken(user._id, user.role),
    });
  } catch (error) {
    console.error('❌ Login error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Public list of doctors, for the patient registration doctor-picker
// @route   GET /api/auth/doctors
const getDoctors = async (req, res) => {
  try {
    const doctors = await User.find({ role: 'doctor' }).select('_id name specialty');
    res.json(doctors);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Patient requests a one-time login code sent to their phone
// @route   POST /api/auth/request-otp
// @access  Public
const requestOtp = async (req, res) => {
  const { phoneNumber } = req.body;

  try {
    if (!phoneNumber) {
      return res.status(400).json({ message: 'phoneNumber is required' });
    }

    const user = await User.findOne({ phoneNumber, role: 'patient' });
    if (!user) {
      return res.status(404).json({ message: 'No patient account found for that phone number' });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    user.otpCode = otp;
    user.otpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);
    await user.save();

    await sendSms(
      phoneNumber,
      `Your AfyaLink login code is ${otp}. It expires in ${OTP_EXPIRY_MINUTES} minutes.`
    );

    res.status(200).json({ success: true, message: 'Verification code sent' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Patient verifies the OTP and receives a login token
// @route   POST /api/auth/verify-otp
// @access  Public
const verifyOtp = async (req, res) => {
  const { phoneNumber, otp } = req.body;

  try {
    if (!phoneNumber || !otp) {
      return res.status(400).json({ message: 'phoneNumber and otp are both required' });
    }

    const user = await User.findOne({ phoneNumber, role: 'patient' }).select('+otpCode +otpExpiresAt');

    if (!user || !user.otpCode || !user.otpExpiresAt) {
      return res.status(400).json({ message: 'No pending verification code for this number' });
    }

    if (user.otpExpiresAt.getTime() < Date.now()) {
      return res.status(400).json({ message: 'Code has expired — request a new one' });
    }

    if (user.otpCode !== otp) {
      return res.status(400).json({ message: 'Incorrect code' });
    }

    user.otpCode = null;
    user.otpExpiresAt = null;
    await user.save();

    res.status(200).json({
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      phoneNumber: user.phoneNumber,
      assignedDoctor: user.assignedDoctor,
      token: generateToken(user._id, user.role), // 🔧 role added
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = { registerUser, loginUser, login, getDoctors, requestOtp, verifyOtp };