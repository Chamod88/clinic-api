const express = require('express');
const router = express.Router();
const appointmentController = require('../controllers/appointmentController');
const { protect, authorize } = require('../middlewares/auth');

// Public route - get available slots
router.get('/slots/:doctorId', appointmentController.getAvailableSlots);

// Protected routes
router.post('/', protect, appointmentController.bookAppointment);
router.get('/my', protect, appointmentController.getMyAppointments);
router.get('/doctor', protect, authorize('doctor'), appointmentController.getDoctorAppointments);
router.get('/admin', protect, authorize('admin'), appointmentController.getAllAppointments);
router.get('/:id', protect, appointmentController.getAppointment);
router.put('/:id/status', protect, authorize('admin', 'doctor'), appointmentController.updateAppointmentStatus);
router.put('/:id/cancel', protect, appointmentController.cancelAppointment);

module.exports = router;
