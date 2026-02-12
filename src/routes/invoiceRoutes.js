const express = require('express');
const router = express.Router();
const invoiceController = require('../controllers/invoiceController');
const { protect, authorize } = require('../middlewares/auth');

// Protected routes
router.get('/my', protect, invoiceController.getMyInvoices);
router.get('/admin', protect, authorize('admin'), invoiceController.getAllInvoices);
router.get('/stats', protect, authorize('admin'), invoiceController.getInvoiceStats);
router.get('/:id', protect, invoiceController.getInvoice);
router.get('/:id/pdf', protect, invoiceController.downloadInvoicePDF);

// Payment and creation routes
router.post('/', protect, authorize('admin', 'doctor'), invoiceController.createInvoice);
router.put('/:id/pay', protect, invoiceController.payInvoice);

module.exports = router;
