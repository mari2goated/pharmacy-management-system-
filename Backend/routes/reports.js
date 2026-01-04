const express = require('express');
const router = express.Router();
const { authMiddleware } = require('../config/auth');
const db = require('../config/database');
const logger = require('../utils/logger');

// Sales report
const getSalesReport = (req, res) => {
  try {
    const { start_date, end_date, group_by = 'day' } = req.query;

    let sql = '';
    let groupBy = '';

    switch (group_by) {
      case 'day':
        groupBy = 'DATE(o.completed_date)';
        break;
      case 'week':
        groupBy = 'strftime("%Y-%W", o.completed_date)';
        break;
      case 'month':
        groupBy = 'strftime("%Y-%m", o.completed_date)';
        break;
      case 'year':
        groupBy = 'strftime("%Y", o.completed_date)';
        break;
      default:
        groupBy = 'DATE(o.completed_date)';
    }

    sql = `
      SELECT ${groupBy} as period,
             COUNT(*) as order_count,
             SUM(o.final_amount) as total_revenue,
             AVG(o.final_amount) as avg_order_value,
             COUNT(DISTINCT o.customer_id) as unique_customers
      FROM orders o
      WHERE o.status = 'completed'
    `;

    const params = [];

    if (start_date) {
      sql += ' AND o.completed_date >= ?';
      params.push(start_date);
    }

    if (end_date) {
      sql += ' AND o.completed_date <= ?';
      params.push(end_date);
    }

    sql += ` GROUP BY ${groupBy} ORDER BY period DESC`;

    db.all(sql, params, (err, report) => {
      if (err) {
        logger.error(`Sales report error: ${err.message}`);
        return res.status(500).json({ 
          success: false, 
          message: 'Database error' 
        });
      }

      // Get top selling medicines
      let topMedicinesSql = `
        SELECT m.name, SUM(oi.quantity) as total_quantity, SUM(oi.total_price) as total_revenue
        FROM order_items oi
        JOIN medicines m ON oi.medicine_id = m.id
        JOIN orders o ON oi.order_id = o.id
        WHERE o.status = 'completed'
      `;

      if (start_date) {
        topMedicinesSql += ' AND o.completed_date >= ?';
      }

      if (end_date) {
        topMedicinesSql += ' AND o.completed_date <= ?';
      }

      topMedicinesSql += ' GROUP BY m.id ORDER BY total_quantity DESC LIMIT 10';

      db.all(topMedicinesSql, params, (err, topMedicines) => {
        if (err) {
          logger.error(`Top medicines error: ${err.message}`);
          return res.status(500).json({ 
            success: false, 
            message: 'Database error' 
          });
        }

        res.json({
          success: true,
          report: {
            summary: report,
            top_medicines: topMedicines
          }
        });
      });
    });
  } catch (error) {
    logger.error(`Sales report error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

// Inventory report
const getInventoryReport = (req, res) => {
  try {
    const { category, status } = req.query;

    let sql = `
      SELECT m.*, 
             (SELECT COUNT(*) FROM order_items oi WHERE oi.medicine_id = m.id) as times_ordered,
             (SELECT SUM(oi.quantity) FROM order_items oi WHERE oi.medicine_id = m.id) as total_sold
      FROM medicines m
      WHERE 1=1
    `;

    const params = [];

    if (category) {
      sql += ' AND m.category = ?';
      params.push(category);
    }

    if (status) {
      sql += ' AND m.status = ?';
      params.push(status);
    }

    sql += ' ORDER BY m.stock ASC';

    db.all(sql, params, (err, inventory) => {
      if (err) {
        logger.error(`Inventory report error: ${err.message}`);
        return res.status(500).json({ 
          success: false, 
          message: 'Database error' 
        });
      }

      // Calculate summary
      const summary = {
        total_items: inventory.length,
        total_stock_value: inventory.reduce((sum, item) => sum + (item.price * item.stock), 0),
        out_of_stock: inventory.filter(item => item.stock === 0).length,
        low_stock: inventory.filter(item => item.stock > 0 && item.stock < item.min_stock).length,
        in_stock: inventory.filter(item => item.stock >= item.min_stock).length
      };

      res.json({
        success: true,
        report: {
          summary,
          inventory
        }
      });
    });
  } catch (error) {
    logger.error(`Inventory report error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

// Customer report
const getCustomerReport = (req, res) => {
  try {
    const sql = `
      SELECT u.id, u.name, u.email, u.phone,
             COUNT(DISTINCT p.id) as prescription_count,
             COUNT(DISTINCT o.id) as order_count,
             SUM(CASE WHEN o.status = 'completed' THEN o.final_amount ELSE 0 END) as total_spent,
             MAX(o.created_at) as last_order_date
      FROM users u
      LEFT JOIN prescriptions p ON u.id = p.customer_id
      LEFT JOIN orders o ON u.id = o.customer_id
      WHERE u.role = 'customer'
      GROUP BY u.id
      ORDER BY total_spent DESC
    `;

    db.all(sql, (err, customers) => {
      if (err) {
        logger.error(`Customer report error: ${err.message}`);
        return res.status(500).json({ 
          success: false, 
          message: 'Database error' 
        });
      }

      res.json({
        success: true,
        customers
      });
    });
  } catch (error) {
    logger.error(`Customer report error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

// Prescription report
const getPrescriptionReport = (req, res) => {
  try {
    const { start_date, end_date } = req.query;

    let sql = `
      SELECT p.*, u.name as customer_name, u2.name as pharmacist_name,
             COUNT(DISTINCT o.id) as order_count,
             SUM(CASE WHEN o.status = 'completed' THEN o.final_amount ELSE 0 END) as total_revenue
      FROM prescriptions p
      LEFT JOIN users u ON p.customer_id = u.id
      LEFT JOIN users u2 ON p.verified_by = u2.id
      LEFT JOIN orders o ON p.id = o.prescription_id
      WHERE 1=1
    `;

    const params = [];

    if (start_date) {
      sql += ' AND p.created_at >= ?';
      params.push(start_date);
    }

    if (end_date) {
      sql += ' AND p.created_at <= ?';
      params.push(end_date);
    }

    sql += ' GROUP BY p.id ORDER BY p.created_at DESC';

    db.all(sql, params, (err, prescriptions) => {
      if (err) {
        logger.error(`Prescription report error: ${err.message}`);
        return res.status(500).json({ 
          success: false, 
          message: 'Database error' 
        });
      }

      // Summary
      const summary = {
        total: prescriptions.length,
        pending: prescriptions.filter(p => p.status === 'pending').length,
        verified: prescriptions.filter(p => p.status === 'verified').length,
        rejected: prescriptions.filter(p => p.status === 'rejected').length,
        total_revenue: prescriptions.reduce((sum, p) => sum + (p.total_revenue || 0), 0)
      };

      res.json({
        success: true,
        report: {
          summary,
          prescriptions
        }
      });
    });
  } catch (error) {
    logger.error(`Prescription report error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

// Routes
router.get('/sales', authMiddleware(['manager']), getSalesReport);
router.get('/inventory', authMiddleware(['manager', 'pharmacist']), getInventoryReport);
router.get('/customers', authMiddleware(['manager']), getCustomerReport);
router.get('/prescriptions', authMiddleware(['manager', 'pharmacist']), getPrescriptionReport);

module.exports = router;