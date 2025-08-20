const express = require('express');
const {
  getStations,
  getStation,
  getStationsInRadius,
  updateSlotStatus,
  getStationQR
} = require('../controllers/stationController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.get('/', getStations);
router.get('/radius/:lat/:lng/:distance', getStationsInRadius);
router.get('/:id', getStation);
router.get('/:id/qr', protect, getStationQR);
router.post('/:stationId/slot/:slotNumber', updateSlotStatus);

module.exports = router;