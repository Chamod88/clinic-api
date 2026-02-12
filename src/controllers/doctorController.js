const Doctor = require('../models/Doctor');
const User = require('../models/User');
const { AppError } = require('../middlewares/error');

// @desc    Get all doctors
// @route   GET /api/doctors
// @access  Public
exports.getDoctors = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      specialization,
      sort = '-createdAt',
      minFee,
      maxFee,
      acceptingPatients
    } = req.query;

    const query = { isVerified: true };

    if (specialization) {
      query.specialization = specialization;
    }

    if (acceptingPatients === 'true') {
      query.isAcceptingNewPatients = true;
    }

    if (minFee || maxFee) {
      query.consultationFee = {};
      if (minFee) query.consultationFee.$gte = minFee;
      if (maxFee) query.consultationFee.$lte = maxFee;
    }

    const doctors = await Doctor.find(query)
      .populate('user', 'name email phone profileImage')
      .sort(sort)
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const count = await Doctor.countDocuments(query);

    res.status(200).json({
      success: true,
      count: doctors.length,
      total: count,
      totalPages: Math.ceil(count / limit),
      currentPage: page,
      data: doctors
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching doctors',
      error: error.message
    });
  }
};

// @desc    Get single doctor
// @route   GET /api/doctors/:id
// @access  Public
exports.getDoctor = async (req, res) => {
  try {
    const doctor = await Doctor.findById(req.params.id)
      .populate('user', 'name email phone profileImage');

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor not found'
      });
    }

    res.status(200).json({
      success: true,
      data: doctor
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching doctor',
      error: error.message
    });
  }
};

// @desc    Create doctor (Admin)
// @route   POST /api/doctors
// @access  Private (Admin)
exports.createDoctor = async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      specialization,
      licenseNumber,
      consultationFee,
      bio,
      availableSlots
    } = req.body;

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'Email already registered'
      });
    }

    // Create user
    const user = await User.create({
      name,
      email,
      password,
      role: 'doctor'
    });

    // Create doctor profile
    const doctor = await Doctor.create({
      user: user._id,
      specialization,
      licenseNumber,
      consultationFee,
      bio,
      availableSlots: availableSlots || []
    });

    res.status(201).json({
      success: true,
      data: {
        user: {
          _id: user._id,
          name: user.name,
          email: user.email
        },
        doctor: {
          _id: doctor._id,
          specialization: doctor.specialization,
          consultationFee: doctor.consultationFee
        }
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error creating doctor',
      error: error.message
    });
  }
};

// @desc    Update doctor
// @route   PUT /api/doctors/:id
// @access  Private (Admin or Doctor)
exports.updateDoctor = async (req, res) => {
  try {
    let doctor = await Doctor.findById(req.params.id);

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor not found'
      });
    }

    // Check authorization
    if (req.user.role !== 'admin' && 
        doctor.user.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this doctor'
      });
    }

    const allowedFields = [
      'specialization', 'qualifications', 'yearsOfExperience',
      'consultationFee', 'bio', 'availableSlots',
      'isAcceptingNewPatients', 'languages'
    ];

    const updates = {};
    allowedFields.forEach(field => {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    });

    doctor = await Doctor.findByIdAndUpdate(
      req.params.id,
      updates,
      { new: true, runValidators: true }
    ).populate('user', 'name email phone');

    res.status(200).json({
      success: true,
      data: doctor
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error updating doctor',
      error: error.message
    });
  }
};

// @desc    Delete doctor
// @route   DELETE /api/doctors/:id
// @access  Private (Admin)
exports.deleteDoctor = async (req, res) => {
  try {
    const doctor = await Doctor.findById(req.params.id);

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor not found'
      });
    }

    // Deactivate user instead of hard delete
    await User.findByIdAndUpdate(doctor.user, { isActive: false });
    await Doctor.findByIdAndUpdate(req.params.id, { isVerified: false });

    res.status(200).json({
      success: true,
      message: 'Doctor removed successfully'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error deleting doctor',
      error: error.message
    });
  }
};

// @desc    Get doctor profile (by logged in doctor)
// @route   GET /api/doctors/myprofile
// @access  Private (Doctor)
exports.getMyProfile = async (req, res) => {
  try {
    const doctor = await Doctor.findOne({ user: req.user.id })
      .populate('user', 'name email phone');

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor profile not found'
      });
    }

    res.status(200).json({
      success: true,
      data: doctor
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching profile',
      error: error.message
    });
  }
};

// @desc    Get specializations list
// @route   GET /api/doctors/specializations
// @access  Public
exports.getSpecializations = async (req, res) => {
  const specializations = [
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
  ];

  res.status(200).json({
    success: true,
    data: specializations
  });
};
