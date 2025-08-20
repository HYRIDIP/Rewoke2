const User = require('../models/User');
const Transaction = require('../models/Transaction');

// @desc    Get user profile
// @route   GET /api/users/profile
// @access  Private
const getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');

    res.json({
      success: true,
      data: user
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Update user profile
// @route   PUT /api/users/profile
// @access  Private
const updateProfile = async (req, res) => {
  try {
    const { username, email } = req.body;
    const user = await User.findById(req.user.id);

    // Check if new username/email is taken by another user
    if (username && username !== user.username) {
      const usernameExists = await User.findOne({ 
        username, 
        _id: { $ne: user._id } 
      });
      if (usernameExists) {
        return res.status(400).json({
          success: false,
          message: 'Username already taken'
        });
      }
      user.username = username;
    }

    if (email && email !== user.email) {
      const emailExists = await User.findOne({ 
        email, 
        _id: { $ne: user._id } 
      });
      if (emailExists) {
        return res.status(400).json({
          success: false,
          message: 'Email already taken'
        });
      }
      user.email = email;
    }

    await user.save();

    res.json({
      success: true,
      data: {
        id: user._id,
        username: user.username,
        email: user.email,
        balance: user.balance,
        deposit: user.deposit
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Get user transactions
// @route   GET /api/users/transactions
// @access  Private
const getTransactions = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const transactions = await Transaction.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('stationId', 'name stationId');

    const total = await Transaction.countDocuments({ userId: req.user.id });

    res.json({
      success: true,
      data: transactions,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Toggle card binding
// @route   POST /api/users/toggle-card
// @access  Private
const toggleCardBinding = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);

    if (user.yookassaPaymentMethodId) {
      // Unbind card
      user.yookassaPaymentMethodId = null;
      await user.save();

      res.json({
        success: true,
        message: 'Card unbound successfully',
        hasCard: false
      });
    } else {
      // For binding, we need to create a payment method through YooKassa
      // This is simplified - in real implementation, you'd use YooKassa's payment method API
      res.json({
        success: true,
        message: 'Card binding initiated',
        hasCard: true,
        // This would typically return a payment method setup URL
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

module.exports = {
  getProfile,
  updateProfile,
  getTransactions,
  toggleCardBinding
};