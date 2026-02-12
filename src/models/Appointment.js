const mongoose = require('mongoose');

const appointmentSchema = new mongoose.Schema({
  patient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Appointment must have a patient']
  },
  doctor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Doctor',
    required: [true, 'Appointment must have a doctor']
  },
  appointmentDate: {
    type: Date,
    required: [true, 'Please specify appointment date'],
    validate: {
      validator: function(value) {
        return value >= new Date();
      },
      message: 'Appointment date cannot be in the past'
    }
  },
  timeSlot: {
    type: String,
    required: [true, 'Please specify time slot'],
    match: [/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Please provide valid time (HH:MM)']
  },
  duration: {
    type: Number,
    default: 30, // Default 30 minutes
    enum: [15, 30, 45, 60, 90, 120]
  },
  status: {
    type: String,
    enum: ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'],
    default: 'PENDING'
  },
  type: {
    type: String,
    enum: ['consultation', 'follow_up', 'emergency', 'checkup'],
    default: 'consultation'
  },
  reason: {
    type: String,
    required: [true, 'Please provide reason for appointment'],
    maxlength: [500, 'Reason cannot be more than 500 characters']
  },
  symptoms: [String],
  notes: {
    patient: String,
    doctor: String
  },
  isFirstVisit: {
    type: Boolean,
    default: true
  },
  // For cancelled appointments
  cancellation: {
    cancelledBy: {
      type: String,
      enum: ['patient', 'doctor', 'admin']
    },
    cancelledAt: Date,
    reason: String
  },
  // For completed appointments
  completion: {
    diagnosis: String,
    prescription: [String],
    followUpRequired: Boolean,
    followUpDate: Date,
    doctorNotes: String
  },
  // Video consultation link (for telemedicine)
  videoLink: String,
  // Reminders
  remindersSent: [{
    type: {
      type: String,
      enum: ['email', 'sms']
    },
    sentAt: Date
  }],
  // Payment status
  paymentStatus: {
    type: String,
    enum: ['PENDING', 'PAID', 'REFUNDED'],
    default: 'PENDING'
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Compound index to prevent double booking
appointmentSchema.index(
  { doctor: 1, appointmentDate: 1, timeSlot: 1, status: 1 },
  { unique: true }
);

// Indexes for queries
appointmentSchema.index({ patient: 1, appointmentDate: -1 });
appointmentSchema.index({ doctor: 1, appointmentDate: -1 });
appointmentSchema.index({ status: 1 });
appointmentSchema.index({ createdAt: -1 });

// Virtual for formatted date
appointmentSchema.virtual('formattedDate').get(function() {
  return this.appointmentDate.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
});

// Virtual for end time calculation
appointmentSchema.virtual('endTime').get(function() {
  const startMinutes = this.timeSlot.split(':').reduce((acc, val) => acc * 60 + parseInt(val));
  const endMinutes = startMinutes + this.duration;
  const hours = Math.floor(endMinutes / 60) % 24;
  const minutes = endMinutes % 60;
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
});

// Static method to check slot availability
appointmentSchema.statics.isSlotAvailable = async function(doctorId, date, timeSlot) {
  const existingAppointment = await this.findOne({
    doctor: doctorId,
    appointmentDate: {
      $gte: new Date(date.setHours(0, 0, 0, 0)),
      $lt: new Date(date.setHours(23, 59, 59, 999))
    },
    timeSlot,
    status: { $in: ['PENDING', 'CONFIRMED'] }
  });
  
  return !existingAppointment;
};

// Pre-save hook to validate status transitions
appointmentSchema.pre('save', function(next) {
  if (this.isModified('status')) {
    // Add status change timestamp logic here if needed
  }
  next();
});

module.exports = mongoose.model('Appointment', appointmentSchema);
