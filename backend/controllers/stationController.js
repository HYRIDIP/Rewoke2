const Station = require('../models/Station');
const generateQR = require('../utils/generateQR');

// @desc    Get all stations
// @route   GET /api/stations
// @access  Public
const getStations = async (req, res) => {
  try {
    const stations = await Station.find({ isActive: true })
      .select('-slots') // Exclude slots details for public listing
      .lean();

    res.json({
      success: true,
      count: stations.length,
      data: stations
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Get single station
// @route   GET /api/stations/:id
// @access  Public
const getStation = async (req, res) => {
  try {
    const station = await Station.findOne({
      $or: [
        { _id: req.params.id },
        { stationId: req.params.id.toUpperCase() }
      ],
      isActive: true
    });

    if (!station) {
      return res.status(404).json({
        success: false,
        message: 'Station not found'
      });
    }

    res.json({
      success: true,
      data: station
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Get stations in radius
// @route   GET /api/stations/radius/:lat/:lng/:distance
// @access  Public
const getStationsInRadius = async (req, res) => {
  try {
    const { lat, lng, distance } = req.params;

    const stations = await Station.find({
      'location.coordinates': {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: [parseFloat(lng), parseFloat(lat)]
          },
          $maxDistance: parseInt(distance)
        }
      },
      isActive: true,
      availableCount: { $gt: 0 }
    }).select('-slots');

    res.json({
      success: true,
      count: stations.length,
      data: stations
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Update station slot status (for Arduino)
// @route   POST /api/stations/:stationId/slot/:slotNumber
// @access  Private (Arduino)
const updateSlotStatus = async (req, res) => {
  try {
    const { stationId, slotNumber } = req.params;
    const { isOccupied, isCharging, isCharged, powerbankId } = req.body;

    const station = await Station.findOne({ stationId: stationId.toUpperCase() });

    if (!station) {
      return res.status(404).json({
        success: false,
        message: 'Station not found'
      });
    }

    const slotIndex = station.slots.findIndex(slot => 
      slot.slotNumber === parseInt(slotNumber)
    );

    if (slotIndex === -1) {
      return res.status(404).json({
        success: false,
        message: 'Slot not found'
      });
    }

    // Update slot status
    station.slots[slotIndex].isOccupied = isOccupied;
    station.slots[slotIndex].isCharging = isCharging;
    station.slots[slotIndex].isCharged = isCharged;
    station.slots[slotIndex].powerbankId = powerbankId;
    station.slots[slotIndex].lastStatusUpdate = new Date();

    await station.save();

    res.json({
      success: true,
      message: 'Slot status updated successfully'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Get station QR code
// @route   GET /api/stations/:id/qr
// @access  Private
const getStationQR = async (req, res) => {
  try {
    const station = await Station.findById(req.params.id);

    if (!station) {
      return res.status(404).json({
        success: false,
        message: 'Station not found'
      });
    }

    const qrData = JSON.stringify({
      stationId: station.stationId,
      type: 'powerbank_station'
    });

    const qrImage = generateQR(qrData, { size: 15 });

    res.json({
      success: true,
      data: {
        qr: `data:image/png;base64,${qrImage}`,
        stationId: station.stationId
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

module.exports = {
  getStations,
  getStation,
  getStationsInRadius,
  updateSlotStatus,
  getStationQR
};