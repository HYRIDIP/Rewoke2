const User = require('../models/User');
const Station = require('../models/Station');
const Transaction = require('../models/Transaction');
const generateQR = require('../utils/generateQR');

// @desc    Get dashboard stats
// @route   GET /api/admin/stats
// @access  Private/Admin
const getDashboardStats = async (req, res) => {
  try {
    const [
      totalUsers,
      totalStations,
      activeStations,
      totalTransactions,
      revenue
    ] = await Promise.all([
      User.countDocuments(),
      Station.countDocuments(),
      Station.countDocuments({ isActive: true }),
      Transaction.countDocuments({ status: 'completed' }),
      Transaction.aggregate([
        { $match: { status: 'completed', type: { $in: ['rent', 'topup'] } } },
        { $group: { _id: null, total: { $sum: '$amount' } } }
      ])
    ]);

    res.json({
      success: true,
      data: {
        totalUsers,
        totalStations,
        activeStations,
        totalTransactions,
        totalRevenue: revenue[0]?.total || 0
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Get all users
// @route   GET /api/admin/users
// @access  Private/Admin
const getUsers = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    const users = await User.find()
      .select('-password')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await User.countDocuments();

    res.json({
      success: true,
      data: users,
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

// @desc    Toggle user block status
// @route   PUT /api/admin/users/:id/block
// @access  Private/Admin
const toggleUserBlock = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    user.isBlocked = !user.isBlocked;
    await user.save();

    res.json({
      success: true,
      message: `User ${user.isBlocked ? 'blocked' : 'unblocked'} successfully`,
      data: {
        id: user._id,
        username: user.username,
        isBlocked: user.isBlocked
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Create station
// @route   POST /api/admin/stations
// @access  Private/Admin
const createStation = async (req, res) => {
  try {
    const {
      stationId,
      name,
      latitude,
      longitude,
      address,
      pricePerHour,
      depositAmount
    } = req.body;

    // Check if station already exists
    const existingStation = await Station.findOne({
      $or: [
        { stationId: stationId.toUpperCase() },
        { 'location.coordinates': [longitude, latitude] }
      ]
    });

    if (existingStation) {
      return res.status(400).json({
        success: false,
        message: 'Station with this ID or location already exists'
      });
    }

    // Initialize slots
    const slots = Array.from({ length: 6 }, (_, i) => ({
      slotNumber: i + 1,
      isOccupied: false,
      isCharging: false,
      isCharged: false,
      powerbankId: null
    }));

    const station = await Station.create({
      stationId: stationId.toUpperCase(),
      name,
      location: {
        type: 'Point',
        coordinates: [parseFloat(longitude), parseFloat(latitude)],
        address
      },
      pricePerHour: parseFloat(pricePerHour),
      depositAmount: parseFloat(depositAmount),
      slots,
      availableCount: 0
    });

    res.status(201).json({
      success: true,
      message: 'Station created successfully',
      data: station
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Get station QR code for admin
// @route   GET /api/admin/stations/:id/qr
// @access  Private/Admin
const getAdminStationQR = async (req, res) => {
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
      type: 'powerbank_station_admin'
    });

    const qrImage = generateQR(qrData, { size: 20 });

    res.json({
      success: true,
      data: {
        qr: `data:image/png;base64,${qrImage}`,
        station: {
          id: station._id,
          stationId: station.stationId,
          name: station.name
        }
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
  getDashboardStats,
  getUsers,
  toggleUserBlock,
  createStation,
  getAdminStationQR
};