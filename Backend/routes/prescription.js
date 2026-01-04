const express = require('express');
const router = express.Router();
const { 
  getAllPrescriptions, 
  getPrescriptionById, 
  addPrescription, 
  verifyPrescription,
  getPendingPrescriptions
} = require('../controllers/prescriptionController');
const { authMiddleware } = require('../config/auth');

// Customer routes
router.get('/', authMiddleware(['customer', 'pharmacist', 'manager']), getAllPrescriptions);
router.get('/pending', authMiddleware(['pharmacist', 'manager']), getPendingPrescriptions);
router.get('/:id', authMiddleware(['customer', 'pharmacist', 'manager']), getPrescriptionById);
router.post('/', authMiddleware(['customer']), addPrescription);

// Pharmacist routes
router.put('/:id/verify', authMiddleware(['pharmacist']), verifyPrescription);

module.exports = router;