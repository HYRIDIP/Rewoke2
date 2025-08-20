const express = require('express');
const {
  createPayment,
  handleWebhook,
  processRent,
  processReturn
} = require('../controllers/paymentController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.post('/create', protect, createPayment);
router.post('/webhook', handleWebhook);
router.post('/rent', protect, processRent);
router.post('/return', protect, processReturn);

module.exports = router;