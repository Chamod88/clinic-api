const mongoose = require('mongoose');

const timeSlotSchema = new mongoose.Schema({
  day: {
    type: String,
    enum: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    required: true
  },
  startTime: {
    type: String,
    required: [true, 'Please provide start time'],
    match: [/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Please provide valid time (HH:MM)']
  },
  endTime: {
    type: String,
    required: [true, 'Please provide end time'],
    match: [/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Please provide valid time (HH:MM)']
  },
  isAvailable: {
    type: Boolean,
    default: true
  }
});

const doctorSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Doctor must have a user account'],
    unique: true
  },
  specialization: {
    type: String,
    required: [true, 'Please specify specialization'],
    enum: [
      'General Practice',
      'Cardiology',
      'Dermatology',
      'Endocrinology',
      'Gastroenterology',
      'Neurology',
      'Oncology',
      'Ophthalmology',
      'Orthopedics',
      'Pediatrics',
      'Psychiatry',
      'Pulmonology',
      'Radiology',
      'Urology',
      'Other'
    ]
  },
  qualifications: [{
    type: String,
    trim: true
  }],
  licenseNumber: {
    type: String,
    required: [true, 'Please provide medical license number'],
    unique: true,
    trim: true
  },
  yearsOfExperience: {
    type: Number,
    default: 0,
    min: [0, 'Years of experience cannot be negative']
  },
  consultationFee: {
    type: Number,
    required: [true, 'Please specify consultation fee'],
    min: [0, 'Consultation fee cannot be negative']
  },
  bio: {
    type: String,
    maxlength: [500, 'Bio cannot be more than 500 characters']
  },
  profileImage: String,
  availableSlots: [timeSlotSchema],
  averageRating: {
    type: Number,
    default: 0,
    min: 0,
    max: 5
  },
  totalReviews: {
    type: Number,
    default: 0
  },
  isAcceptingNewPatients: {
    type: Boolean,
    default: true
  },
  isVerified: {
    type: Boolean,
    default: false
  },
  languages: [{
    type: String,
    trim: true
  }],
  education: [{
    institution: String,
    degree: String,
    year: Number
  }],
  awards: [String],
  memberships: [String]
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for better query performance
doctorSchema.index({ specialization: 1 });
doctorSchema.index({ 'availableSlots.day': 1 });
doctorSchema.index({ averageRating: -1 });
doctorSchema.index({ consultationFee: 1 });

// Method to get available slots for a specific day
doctorSchema.methods.getAvailableSlotsForDay = function(day) {
  return this.availableSlots.filter(
    slot => slot.day === day && slot.isAvailable
  );
};

module.exports = mongoose.model('Doctor', doctorSchema);
