const express = require('express');
const router = express.Router();
const { 
  getAllMedicines, 
  getMedicineById, 
  addMedicine, 
  updateMedicine, 
  deleteMedicine,
  getLowStockMedicines,
  getMedicineCategories
} = require('../controllers/medicineController');
const { authMiddleware } = require('../config/auth');

// Public routes
router.get('/', getAllMedicines);
router.get('/categories', getMedicineCategories);
router.get('/low-stock', authMiddleware(['pharmacist', 'manager']), getLowStockMedicines);
router.get('/:id', getMedicineById);

// Protected routes - manager/pharmacist only
router.post('/', authMiddleware(['manager', 'pharmacist']), addMedicine);
router.put('/:id', authMiddleware(['manager', 'pharmacist']), updateMedicine);
router.delete('/:id', authMiddleware(['manager']), deleteMedicine);

module.exports = router;