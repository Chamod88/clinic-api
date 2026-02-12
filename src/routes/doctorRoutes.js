const express = require('express');
const router = express.Router();
const doctorController = require('../controllers/doctorController');
const { protect, authorize } = require('../middlewares/auth');

// Public routes
router.get('/', doctorController.getDoctors);
router.get('/specializations', doctorController.getSpecializations);
router.get('/:id', doctorController.getDoctor);

// Protected routes
router.get('/profile/my', protect, authorize('doctor'), doctorController.getMyProfile);

// Admin/Doctor routes
router.post('/', protect, authorize('admin'), doctorController.createDoctor);
router.put('/:id', protect, authorize('admin', 'doctor'), doctorController.updateDoctor);
router.delete('/:id', protect, authorize('admin'), doctorController.deleteDoctor);

module.exports = router;
