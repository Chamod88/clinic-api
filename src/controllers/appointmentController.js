const Appointment = require('../models/Appointment');
const Doctor = require('../models/Doctor');
const Invoice = require('../models/Invoice');
const mongoose = require('mongoose');

// @desc    Book appointment
// @route   POST /api/appointments
// @access  Private
exports.bookAppointment = async (req, res) => {
  try {
    const { doctorId, appointmentDate, timeSlot, type, reason, symptoms } = req.body;

    // Check if doctor exists and is available
    const doctor = await Doctor.findById(doctorId);
    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor not found'
      });
    }

    if (!doctor.isAcceptingNewPatients) {
      return res.status(400).json({
        success: false,
        message: 'Doctor is not accepting new patients'
      });
    }

    // Check for existing appointment (double booking prevention)
    const appointmentDateObj = new Date(appointmentDate);
    const existingAppointment = await Appointment.findOne({
      doctor: doctorId,
      appointmentDate: {
        $gte: new Date(appointmentDateObj.setHours(0, 0, 0, 0)),
        $lt: new Date(appointmentDateObj.setHours(23, 59, 59, 999))
      },
      timeSlot,
      status: { $in: ['PENDING', 'CONFIRMED'] }
    });

    if (existingAppointment) {
      return res.status(400).json({
        success: false,
        message: 'This time slot is already booked'
      });
    }

    const appointment = await Appointment.create({
      patient: req.user.id,
      doctor: doctorId,
      appointmentDate,
      timeSlot,
      type: type || 'consultation',
      reason,
      symptoms: symptoms || []
    });

    await appointment.populate('doctor', 'specialization consultationFee');
    await appointment.populate('patient', 'name email phone');

    res.status(201).json({
      success: true,
      data: appointment
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error booking appointment',
      error: error.message
    });
  }
};

// @desc    Get my appointments (Patient)
// @route   GET /api/appointments/my
// @access  Private
exports.getMyAppointments = async (req, res) => {
  try {
    const { status, page = 1, limit = 10 } = req.query;

    const query = { patient: req.user.id };
    if (status) query.status = status;

    const appointments = await Appointment.find(query)
      .populate('doctor', 'specialization consultationFee')
      .populate('doctor.user', 'name')
      .sort('-createdAt')
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const count = await Appointment.countDocuments(query);

    res.status(200).json({
      success: true,
      count: appointments.length,
      total: count,
      totalPages: Math.ceil(count / limit),
      currentPage: page,
      data: appointments
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching appointments',
      error: error.message
    });
  }
};

// @desc    Get doctor appointments
// @route   GET /api/appointments/doctor
// @access  Private (Doctor)
exports.getDoctorAppointments = async (req, res) => {
  try {
    const { date, status, page = 1, limit = 10 } = req.query;

    // Get doctor's profile
    const doctor = await Doctor.findOne({ user: req.user.id });
    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor profile not found'
      });
    }

    const query = { doctor: doctor._id };
    
    if (date) {
      const dateObj = new Date(date);
      query.appointmentDate = {
        $gte: new Date(dateObj.setHours(0, 0, 0, 0)),
        $lt: new Date(dateObj.setHours(23, 59, 59, 999))
      };
    }

    if (status) query.status = status;

    const appointments = await Appointment.find(query)
      .populate('patient', 'name email phone')
      .sort('appointmentDate timeSlot')
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const count = await Appointment.countDocuments(query);

    res.status(200).json({
      success: true,
      count: appointments.length,
      total: count,
      totalPages: Math.ceil(count / limit),
      currentPage: page,
      data: appointments
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching appointments',
      error: error.message
    });
  }
};

// @desc    Get all appointments (Admin)
// @route   GET /api/appointments/admin
// @access  Private (Admin)
exports.getAllAppointments = async (req, res) => {
  try {
    const { status, doctorId, patientId, date, page = 1, limit = 20 } = req.query;

    const query = {};
    if (status) query.status = status;
    if (doctorId) query.doctor = doctorId;
    if (patientId) query.patient = patientId;
    if (date) {
      const dateObj = new Date(date);
      query.appointmentDate = {
        $gte: new Date(dateObj.setHours(0, 0, 0, 0)),
        $lt: new Date(dateObj.setHours(23, 59, 59, 999))
      };
    }

    const appointments = await Appointment.find(query)
      .populate('patient', 'name email phone')
      .populate('doctor', 'specialization consultationFee')
      .populate('doctor.user', 'name')
      .sort('-createdAt')
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const count = await Appointment.countDocuments(query);

    res.status(200).json({
      success: true,
      count: appointments.length,
      total: count,
      totalPages: Math.ceil(count / limit),
      currentPage: page,
      data: appointments
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching appointments',
      error: error.message
    });
  }
};

// @desc    Get single appointment
// @route   GET /api/appointments/:id
// @access  Private
exports.getAppointment = async (req, res) => {
  try {
    const appointment = await Appointment.findById(req.params.id)
      .populate('patient', 'name email phone')
      .populate('doctor')
      .populate('doctor.user', 'name');

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found'
      });
    }

    // Check authorization
    const isPatient = appointment.patient._id.toString() === req.user.id;
    const isDoctor = appointment.doctor.user._id.toString() === req.user.id;
    const isAdmin = req.user.role === 'admin';

    if (!isPatient && !isDoctor && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view this appointment'
      });
    }

    res.status(200).json({
      success: true,
      data: appointment
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching appointment',
      error: error.message
    });
  }
};

// @desc    Update appointment status
// @route   PUT /api/appointments/:id/status
// @access  Private
exports.updateAppointmentStatus = async (req, res) => {
  try {
    const { status, reason } = req.body;

    let appointment = await Appointment.findById(req.params.id);

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found'
      });
    }

    // Check authorization
    const isDoctor = appointment.doctor.toString() === req.user.id;
    const isPatient = appointment.patient.toString() === req.user.id;
    const isAdmin = req.user.role === 'admin';

    if (!isDoctor && !isPatient && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this appointment'
      });
    }

    // Status transition validation
    const validTransitions = {
      PENDING: ['CONFIRMED', 'CANCELLED'],
      CONFIRMED: ['COMPLETED', 'CANCELLED', 'NO_SHOW'],
      COMPLETED: [],
      CANCELLED: [],
      NO_SHOW: ['CANCELLED']
    };

    if (!validTransitions[appointment.status].includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot transition from ${appointment.status} to ${status}`
      });
    }

    // Handle cancellation
    if (status === 'CANCELLED') {
      appointment.cancellation = {
        cancelledBy: isDoctor ? 'doctor' : 'patient',
        cancelledAt: new Date(),
        reason: reason || 'Cancelled by user'
      };
    }

    // Handle completion - create invoice
    if (status === 'COMPLETED' && appointment.status !== 'COMPLETED') {
      const doctor = await Doctor.findById(appointment.doctor);
      
      await Invoice.create({
        invoiceNumber: `INV-${Date.now()}`,
        patient: appointment.patient,
        doctor: appointment.doctor,
        appointment: appointment._id,
        items: [{
          description: `Consultation - ${appointment.reason}`,
          quantity: 1,
          unitPrice: doctor.consultationFee,
          total: doctor.consultationFee
        }],
        dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
      });
    }

    appointment.status = status;
    await appointment.save();

    res.status(200).json({
      success: true,
      data: appointment
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error updating appointment',
      error: error.message
    });
  }
};

// @desc    Cancel appointment
// @route   PUT /api/appointments/:id/cancel
// @access  Private
exports.cancelAppointment = async (req, res) => {
  try {
    const { reason } = req.body;

    const appointment = await Appointment.findById(req.params.id);

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found'
      });
    }

    if (appointment.status === 'COMPLETED' || appointment.status === 'CANCELLED') {
      return res.status(400).json({
        success: false,
        message: 'Cannot cancel this appointment'
      });
    }

    appointment.status = 'CANCELLED';
    appointment.cancellation = {
      cancelledBy: appointment.patient.toString() === req.user.id ? 'patient' : 'doctor',
      cancelledAt: new Date(),
      reason: reason || 'Cancelled by user'
    };

    await appointment.save();

    res.status(200).json({
      success: true,
      message: 'Appointment cancelled successfully',
      data: appointment
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error cancelling appointment',
      error: error.message
    });
  }
};

// @desc    Get available slots for a doctor
// @route   GET /api/appointments/slots/:doctorId
// @access  Public
exports.getAvailableSlots = async (req, res) => {
  try {
    const { date } = req.query;
    const doctor = await Doctor.findById(req.params.doctorId);

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor not found'
      });
    }

    const dateObj = new Date(date || Date.now());
    const dayName = dateObj.toLocaleDateString('en-US', { weekday: 'long' });

    // Get doctor's available slots for this day
    const availableSlots = doctor.availableSlots.filter(
      slot => slot.day === dayName && slot.isAvailable
    );

    // Get booked slots for this date
    const bookedAppointments = await Appointment.find({
      doctor: doctor._id,
      appointmentDate: {
        $gte: new Date(dateObj.setHours(0, 0, 0, 0)),
        $lt: new Date(dateObj.setHours(23, 59, 59, 999))
      },
      status: { $in: ['PENDING', 'CONFIRMED'] }
    });

    const bookedSlots = bookedAppointments.map(a => a.timeSlot);

    // Filter out booked slots
    const freeSlots = availableSlots.filter(slot => {
      // Generate all possible time slots
      const startHour = parseInt(slot.startTime.split(':')[0]);
      const startMin = parseInt(slot.startTime.split(':')[1]);
      const endHour = parseInt(slot.endTime.split(':')[0]);
      const endMin = parseInt(slot.endTime.split(':')[1]);
      
      const slots = [];
      let currentHour = startHour;
      let currentMin = startMin;
      
      while (currentHour < endHour || (currentHour === endHour && currentMin < endMin)) {
        const timeString = `${currentHour.toString().padStart(2, '0')}:${currentMin.toString().padStart(2, '0')}`;
        if (!bookedSlots.includes(timeString)) {
          slots.push(timeString);
        }
        currentMin += 30;
        if (currentMin >= 60) {
          currentHour += 1;
          currentMin -= 60;
        }
      }
      
      return slots;
    });

    res.status(200).json({
      success: true,
      data: {
        date: dateObj,
        day: dayName,
        availableSlots: freeSlots.flat()
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching slots',
      error: error.message
    });
  }
};
