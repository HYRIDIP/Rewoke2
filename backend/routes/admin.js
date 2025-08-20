const express = require('express');
const {
  getDashboardStats,
  getUsers,
  toggleUserBlock,
  createStation,
  getAdminStationQR
} = require('../controllers/adminController');
const { protect } = require('../middleware/auth');
const { admin } = require('../middleware/role');

const router = express.Router();

// All admin routes require both authentication and admin role
router.use(protect);
router.use(admin);

router.get('/stats', getDashboardStats);
router.get('/users', getUsers);
router.put('/users/:id/block', toggleUserBlock);
router.post('/stations', createStation);
router.get('/stations/:id/qr', getAdminStationQR);

module.exports = router;