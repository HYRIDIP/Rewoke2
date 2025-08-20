const mongoose = require('mongoose');

const SlotSchema = new mongoose.Schema({
  slotNumber: {
    type: Number,
    required: true,
    min: 1,
    max: 6
  },
  isOccupied: {
    type: Boolean,
    default: false
  },
  isCharging: {
    type: Boolean,
    default: false
  },
  isCharged: {
    type: Boolean,
    default: false
  },
  powerbankId: {
    type: String,
    default: null
  },
  lastStatusUpdate: {
    type: Date,
    default: Date.now
  }
});

const StationSchema = new mongoose.Schema({
  stationId: {
    type: String,
    required: [true, 'Station ID is required'],
    unique: true,
    uppercase: true,
    match: [/^[A-Z0-9_]+$/, 'Station ID can only contain letters, numbers and underscores']
  },
  name: {
    type: String,
    required: [true, 'Station name is required'],
    trim: true,
    maxlength: [100, 'Station name cannot exceed 100 characters']
  },
  location: {
    type: {
      type: String,
      enum: ['Point'],
      required: true,
      default: 'Point'
    },
    coordinates: {
      type: [Number], // [longitude, latitude]
      required: true,
      index: '2dsphere'
    },
    address: {
      type: String,
      required: true
    }
  },
  pricePerHour: {
    type: Number,
    required: true,
    min: [1, 'Price per hour must be at least 1']
  },
  depositAmount: {
    type: Number,
    required: true,
    min: [700, 'Deposit amount must be at least 700']
  },
  availableCount: {
    type: Number,
    default: 6,
    min: 0,
    max: 6
  },
  totalSlots: {
    type: Number,
    default: 6,
    immutable: true
  },
  slots: [SlotSchema],
  isActive: {
    type: Boolean,
    default: true
  },
  imageUrl: {
    type: String,
    default: '/images/station-default.jpg'
  }
}, {
  timestamps: true
});

// Create 2dsphere index for location-based queries
StationSchema.index({ 'location.coordinates': '2dsphere' });

// Pre-save middleware to update availableCount
StationSchema.pre('save', function(next) {
  this.availableCount = this.slots.filter(slot => 
    slot.isOccupied && slot.isCharged
  ).length;
  next();
});

module.exports = mongoose.model('Station', StationSchema);