const express = require('express');
const {
  getProfile,
  updateProfile,
  getTransactions,
  toggleCardBinding
} = require('../controllers/userController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.get('/profile', protect, getProfile);
router.put('/profile', protect, updateProfile);
router.get('/transactions', protect, getTransactions);
router.post('/toggle-card', protect, toggleCardBinding);

module.exports = router;