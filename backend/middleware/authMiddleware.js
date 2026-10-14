// backend/middleware/authMiddleware.js
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    try {
      // Extract token from Bearer header
      token = req.headers.authorization.split(' ')[1];

      // Verify token
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secret123');

      // Attach user object to request (excluding password)
      req.user = await User.findById(decoded.id).select('-password');

      console.log('🔐 Token decoded - User ID:', decoded.id);
      console.log('👤 User found - Role:', req.user?.role);
      console.log('👤 User found - Email:', req.user?.email);

      if (!req.user) {
        console.log('❌ User not found in database');
        return res.status(401).json({ success: false, error: 'User account no longer exists' });
      }

      return next();
    } catch (error) {
      console.error('JWT verification failed:', error.message);
      return res.status(401).json({ success: false, error: 'Not authorized, token failed' });
    }
  }

  if (!token) {
    console.log('❌ No token provided');
    return res.status(401).json({ success: false, error: 'Not authorized, no token provided' });
  }
};

// 🆕 Role gate — use after `protect` on any route that should only be
// reachable by specific roles, e.g. requireRole('doctor').
const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    console.log('🔍 requireRole check - Allowed:', allowedRoles);
    console.log('🔍 requireRole check - User role:', req.user?.role);
    
    if (!req.user) {
      console.log('❌ No user in request');
      return res.status(401).json({ success: false, error: 'Not authorized, user not found' });
    }
    
    if (!allowedRoles.includes(req.user.role)) {
      console.log(`❌ Role "${req.user.role}" not allowed. Allowed: ${allowedRoles.join(', ')}`);
      return res.status(403).json({ 
        success: false, 
        error: `Insufficient permissions for this action. Required role: ${allowedRoles.join(' or ')}` 
      });
    }
    
    console.log('✅ Role check passed');
    next();
  };
};

module.exports = { protect, requireRole };