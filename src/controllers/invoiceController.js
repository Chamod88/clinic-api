const Invoice = require('../models/Invoice');
const Appointment = require('../models/Appointment');
const Doctor = require('../models/Doctor');

// @desc    Get my invoices (Patient)
// @route   GET /api/invoices/my
// @access  Private
exports.getMyInvoices = async (req, res) => {
  try {
    const { status, page = 1, limit = 10 } = req.query;

    const query = { patient: req.user.id };
    if (status) query.status = status;

    const invoices = await Invoice.find(query)
      .populate('doctor', 'specialization')
      .populate('doctor.user', 'name')
      .populate('appointment', 'appointmentDate')
      .sort('-createdAt')
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const count = await Invoice.countDocuments(query);

    res.status(200).json({
      success: true,
      count: invoices.length,
      total: count,
      totalPages: Math.ceil(count / limit),
      currentPage: page,
      data: invoices
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching invoices',
      error: error.message
    });
  }
};

// @desc    Get all invoices (Admin)
// @route   GET /api/invoices/admin
// @access  Private (Admin)
exports.getAllInvoices = async (req, res) => {
  try {
    const { status, patientId, doctorId, page = 1, limit = 20 } = req.query;

    const query = {};
    if (status) query.status = status;
    if (patientId) query.patient = patientId;
    if (doctorId) query.doctor = doctorId;

    const invoices = await Invoice.find(query)
      .populate('patient', 'name email phone')
      .populate('doctor', 'specialization')
      .populate('doctor.user', 'name')
      .populate('appointment', 'appointmentDate')
      .sort('-createdAt')
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const count = await Invoice.countDocuments(query);

    // Calculate summary
    const summary = await Invoice.aggregate([
      { $group: {
        _id: '$status',
        count: { $sum: 1 },
        total: { $sum: '$totalAmount' }
      }}
    ]);

    res.status(200).json({
      success: true,
      count: invoices.length,
      total: count,
      totalPages: Math.ceil(count / limit),
      currentPage: page,
      summary,
      data: invoices
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching invoices',
      error: error.message
    });
  }
};

// @desc    Get single invoice
// @route   GET /api/invoices/:id
// @access  Private
exports.getInvoice = async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id)
      .populate('patient', 'name email phone address')
      .populate('doctor', 'specialization consultationFee')
      .populate('doctor.user', 'name')
      .populate('appointment', 'appointmentDate timeSlot reason');

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found'
      });
    }

    // Check authorization
    const isPatient = invoice.patient._id.toString() === req.user.id;
    const isDoctor = invoice.doctor.user._id.toString() === req.user.id;
    const isAdmin = req.user.role === 'admin';

    if (!isPatient && !isDoctor && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view this invoice'
      });
    }

    res.status(200).json({
      success: true,
      data: invoice
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching invoice',
      error: error.message
    });
  }
};

// @desc    Create invoice (Admin/Doctor)
// @route   POST /api/invoices
// @access  Private (Admin, Doctor)
exports.createInvoice = async (req, res) => {
  try {
    const { patientId, doctorId, items, dueDate, notes } = req.body;

    // Verify appointment exists
    let appointmentId = req.body.appointmentId;
    if (!appointmentId && items && items[0]) {
      // Create from appointment if not provided
      const appointment = await Appointment.findOne({
        patient: patientId,
        doctor: doctorId,
        status: 'COMPLETED'
      }).sort('-createdAt');
      
      if (appointment) {
        appointmentId = appointment._id;
      }
    }

    const doctor = await Doctor.findById(doctorId);
    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor not found'
      });
    }

    // Calculate totals
    const subtotal = items.reduce((sum, item) => sum + item.total, 0);
    const taxAmount = subtotal * 0.1; // 10% tax
    const totalAmount = subtotal + taxAmount;

    const invoice = await Invoice.create({
      invoiceNumber: `INV-${Date.now()}`,
      patient: patientId,
      doctor: doctorId,
      appointment: appointmentId,
      items,
      subtotal,
      taxRate: 10,
      taxAmount,
      totalAmount,
      dueDate,
      notes,
      generatedBy: req.user.id
    });

    await invoice.populate('patient', 'name email');
    await invoice.populate('doctor.user', 'name');

    res.status(201).json({
      success: true,
      data: invoice
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error creating invoice',
      error: error.message
    });
  }
};

// @desc    Pay invoice
// @route   PUT /api/invoices/:id/pay
// @access  Private
exports.payInvoice = async (req, res) => {
  try {
    const { paymentMethod, transactionId, notes } = req.body;

    const invoice = await Invoice.findById(req.params.id);

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found'
      });
    }

    // Check authorization
    if (invoice.patient.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to pay this invoice'
      });
    }

    if (invoice.status === 'PAID') {
      return res.status(400).json({
        success: false,
        message: 'Invoice is already paid'
      });
    }

    // Add payment
    invoice.payments.push({
      amount: invoice.balanceDue,
      paymentMethod,
      transactionId,
      paidAt: new Date(),
      notes
    });

    invoice.totalPaid += invoice.balanceDue;
    invoice.balanceDue = 0;
    invoice.status = 'PAID';

    await invoice.save();

    res.status(200).json({
      success: true,
      message: 'Invoice paid successfully',
      data: invoice
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error processing payment',
      error: error.message
    });
  }
};

// @desc    Get invoice statistics (Admin)
// @route   GET /api/invoices/stats
// @access  Private (Admin)
exports.getInvoiceStats = async (req, res) => {
  try {
    const stats = await Invoice.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalAmount: { $sum: '$totalAmount' },
          totalPaid: { $sum: '$totalPaid' },
          totalBalance: { $sum: '$balanceDue' }
        }
      }
    ]);

    const monthlyRevenue = await Invoice.aggregate([
      { $match: { status: 'PAID' }},
      {
        $group: {
          _id: {
            year: { $year: '$paidAt' },
            month: { $month: '$paidAt' }
          },
          revenue: { $sum: '$totalPaid' }
        }
      },
      { $sort: { '_id.year': -1, '_id.month': -1 }},
      { $limit: 12 }
    ]);

    res.status(200).json({
      success: true,
      data: {
        byStatus: stats,
        monthlyRevenue
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching stats',
      error: error.message
    });
  }
};

// @desc    Download invoice PDF (placeholder)
// @route   GET /api/invoices/:id/pdf
// @access  Private
exports.downloadInvoicePDF = async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id)
      .populate('patient', 'name email address')
      .populate('doctor.user', 'name')
      .populate('appointment');

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found'
      });
    }

    // In production, use PDFKit or similar to generate PDF
    // For now, return JSON that can be used to generate PDF
    res.status(200).json({
      success: true,
      message: 'PDF generation endpoint - integrate with PDFKit',
      data: {
        invoiceNumber: invoice.invoiceNumber,
        issueDate: invoice.issueDate,
        dueDate: invoice.dueDate,
        patient: invoice.patient,
        doctor: invoice.doctor,
        items: invoice.items,
        subtotal: invoice.subtotal,
        taxAmount: invoice.taxAmount,
        totalAmount: invoice.totalAmount,
        status: invoice.status
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error generating PDF',
      error: error.message
    });
  }
};
