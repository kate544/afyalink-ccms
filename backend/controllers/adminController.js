const User = require('../models/User');
const Payment = require('../models/Payment'); // 🆕 Import Payment model

// @desc    Get all users (excluding passwords)
// @route   GET /api/admin/users
// @access  Private (admin only)
const getAllUsers = async (req, res) => {
  try {
    const users = await User.find()
      .select('-password')
      .sort({ createdAt: -1 });
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// @desc    Get all payments (Admin view)
// @route   GET /api/admin/payments
// @access  Private (admin only)
const getAllPayments = async (req, res) => {
  try {
    // Populate patient details so the admin can see who made the payment
    const payments = await Payment.find()
      .populate('patient', 'name email')
      .populate('doctor', 'name email')
      .sort({ paidAt: -1 });

    res.json(payments);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// @desc    Delete a user
// @route   DELETE /api/admin/users/:id
// @access  Private (admin only)
const deleteUser = async (req, res) => {
  try {
    if (req.user._id.toString() === req.params.id) {
      return res.status(400).json({ error: 'You cannot delete your own admin account.' });
    }
    
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    
    res.json({ success: true, message: 'User deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

module.exports = { getAllUsers, getAllPayments, deleteUser };