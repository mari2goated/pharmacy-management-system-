const express = require('express');
const router = express.Router();
const { authMiddleware } = require('../config/auth');
const db = require('../config/database');
const logger = require('../utils/logger');

// Dashboard statistics
const getDashboardStats = (req, res) => {
  try {
    const user = req.user;
    const stats = {};

    // Get today's date
    const today = new Date().toISOString().split('T')[0];

    // Different stats based on role
    switch (user.role) {
      case 'manager':
        // Total revenue
        db.get(
          `SELECT SUM(final_amount) as total_revenue 
           FROM orders 
           WHERE status = 'completed' AND DATE(completed_date) = ?`,
          [today],
          (err, revenue) => {
            if (err) logger.error(`Revenue error: ${err.message}`);
            stats.today_revenue = revenue?.total_revenue || 0;

            // Pending orders
            db.get(
              "SELECT COUNT(*) as count FROM orders WHERE status = 'pending'",
              (err, pending) => {
                if (err) logger.error(`Pending orders error: ${err.message}`);
                stats.pending_orders = pending?.count || 0;

                // Low stock items
                db.get(
                  "SELECT COUNT(*) as count FROM medicines WHERE stock < min_stock AND stock > 0",
                  (err, lowStock) => {
                    if (err) logger.error(`Low stock error: ${err.message}`);
                    stats.low_stock_items = lowStock?.count || 0;

                    // Today's customers
                    db.get(
                      `SELECT COUNT(DISTINCT customer_id) as count 
                       FROM orders 
                       WHERE DATE(created_at) = ?`,
                      [today],
                      (err, customers) => {
                        if (err) logger.error(`Customers error: ${err.message}`);
                        stats.today_customers = customers?.count || 0;

                        res.json({
                          success: true,
                          stats
                        });
                      }
                    );
                  }
                );
              }
            );
          }
        );
        break;

      case 'pharmacist':
        // Pending prescriptions
        db.get(
          "SELECT COUNT(*) as count FROM prescriptions WHERE status = 'pending'",
          (err, pending) => {
            if (err) logger.error(`Pending prescriptions error: ${err.message}`);
            stats.pending_prescriptions = pending?.count || 0;

            // Low stock items
            db.get(
              "SELECT COUNT(*) as count FROM medicines WHERE stock < min_stock AND stock > 0",
              (err, lowStock) => {
                if (err) logger.error(`Low stock error: ${err.message}`);
                stats.low_stock_items = lowStock?.count || 0;

                // Verified today
                db.get(
                  `SELECT COUNT(*) as count 
                   FROM prescriptions 
                   WHERE status = 'verified' AND DATE(verified_date) = ? AND verified_by = ?`,
                  [today, user.userId],
                  (err, verified) => {
                    if (err) logger.error(`Verified error: ${err.message}`);
                    stats.verified_today = verified?.count || 0;

                    res.json({
                      success: true,
                      stats
                    });
                  }
                );
              }
            );
          }
        );
        break;

      case 'cashier':
        // Pending payments
        db.get(
          "SELECT COUNT(*) as count FROM orders WHERE status = 'pending'",
          (err, pending) => {
            if (err) logger.error(`Pending payments error: ${err.message}`);
            stats.pending_payments = pending?.count || 0;

            // Today's revenue
            db.get(
              `SELECT SUM(final_amount) as revenue 
               FROM orders 
               WHERE status = 'completed' AND cashier_id = ? AND DATE(completed_date) = ?`,
              [user.userId, today],
              (err, revenue) => {
                if (err) logger.error(`Revenue error: ${err.message}`);
                stats.today_revenue = revenue?.revenue || 0;

                // Today's transactions
                db.get(
                  `SELECT COUNT(*) as count 
                   FROM orders 
                   WHERE status = 'completed' AND cashier_id = ? AND DATE(completed_date) = ?`,
                  [user.userId, today],
                  (err, transactions) => {
                    if (err) logger.error(`Transactions error: ${err.message}`);
                    stats.today_transactions = transactions?.count || 0;

                    res.json({
                      success: true,
                      stats
                    });
                  }
                );
              }
            );
          }
        );
        break;

      case 'customer':
        // Total prescriptions
        db.get(
          'SELECT COUNT(*) as count FROM prescriptions WHERE customer_id = ?',
          [user.userId],
          (err, prescriptions) => {
            if (err) logger.error(`Prescriptions error: ${err.message}`);
            stats.total_prescriptions = prescriptions?.count || 0;

            // Total orders
            db.get(
              'SELECT COUNT(*) as count FROM orders WHERE customer_id = ?',
              [user.userId],
              (err, orders) => {
                if (err) logger.error(`Orders error: ${err.message}`);
                stats.total_orders = orders?.count || 0;

                // Total spent
                db.get(
                  `SELECT SUM(final_amount) as spent 
                   FROM orders 
                   WHERE customer_id = ? AND status = 'completed'`,
                  [user.userId],
                  (err, spent) => {
                    if (err) logger.error(`Spent error: ${err.message}`);
                    stats.total_spent = spent?.spent || 0;

                    // Completed orders
                    db.get(
                      `SELECT COUNT(*) as count 
                       FROM orders 
                       WHERE customer_id = ? AND status = 'completed'`,
                      [user.userId],
                      (err, completed) => {
                        if (err) logger.error(`Completed orders error: ${err.message}`);
                        stats.completed_orders = completed?.count || 0;

                        res.json({
                          success: true,
                          stats
                        });
                      }
                    );
                  }
                );
              }
            );
          }
        );
        break;

      case 'supplier':
        // Pending orders
        db.get(
          "SELECT COUNT(*) as count FROM stock_requests WHERE status = 'pending' AND supplier_id = ?",
          [user.userId],
          (err, pending) => {
            if (err) logger.error(`Pending orders error: ${err.message}`);
            stats.pending_orders = pending?.count || 0;

            // Completed deliveries
            db.get(
              `SELECT COUNT(*) as count 
               FROM deliveries d
               JOIN stock_requests sr ON d.request_id = sr.id
               WHERE d.status = 'delivered' AND sr.supplier_id = ?`,
              [user.userId],
              (err, deliveries) => {
                if (err) logger.error(`Deliveries error: ${err.message}`);
                stats.completed_deliveries = deliveries?.count || 0;

                // Total products
                db.get(
                  'SELECT COUNT(*) as count FROM medicines',
                  (err, products) => {
                    if (err) logger.error(`Products error: ${err.message}`);
                    stats.total_products = products?.count || 0;

                    res.json({
                      success: true,
                      stats
                    });
                  }
                );
              }
            );
          }
        );
        break;

      default:
        res.json({
          success: true,
          stats: {}
        });
    }
  } catch (error) {
    logger.error(`Dashboard stats error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

// Recent activity
const getRecentActivity = (req, res) => {
  try {
    const user = req.user;
    let sql = '';
    const params = [];

    switch (user.role) {
      case 'customer':
        sql = `
          (SELECT 'order' as type, id, created_at, 'Order placed' as description 
           FROM orders WHERE customer_id = ? ORDER BY created_at DESC LIMIT 5)
          UNION
          (SELECT 'prescription' as type, id, created_at, 'Prescription submitted' as description 
           FROM prescriptions WHERE customer_id = ? ORDER BY created_at DESC LIMIT 5)
          ORDER BY created_at DESC LIMIT 10
        `;
        params.push(user.userId, user.userId);
        break;

      case 'pharmacist':
        sql = `
          SELECT 'prescription' as type, id, verified_date as created_at, 
                 CASE WHEN status = 'verified' THEN 'Prescription verified' 
                      ELSE 'Prescription reviewed' END as description
          FROM prescriptions 
          WHERE verified_by = ? 
          ORDER BY verified_date DESC 
          LIMIT 10
        `;
        params.push(user.userId);
        break;

      case 'cashier':
        sql = `
          SELECT 'order' as type, id, completed_date as created_at, 'Payment processed' as description
          FROM orders 
          WHERE cashier_id = ? 
          ORDER BY completed_date DESC 
          LIMIT 10
        `;
        params.push(user.userId);
        break;

      default:
        return res.json({
          success: true,
          activity: []
        });
    }

    db.all(sql, params, (err, activity) => {
      if (err) {
        logger.error(`Recent activity error: ${err.message}`);
        return res.status(500).json({ 
          success: false, 
          message: 'Database error' 
        });
      }

      res.json({
        success: true,
        activity
      });
    });
  } catch (error) {
    logger.error(`Recent activity error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

// Sales chart data (for manager)
const getSalesData = (req, res) => {
  try {
    const { period = '7days' } = req.query;
    let sql = '';
    
    switch (period) {
      case '7days':
        sql = `
          SELECT DATE(completed_date) as date, SUM(final_amount) as revenue
          FROM orders 
          WHERE status = 'completed' AND completed_date >= date('now', '-7 days')
          GROUP BY DATE(completed_date)
          ORDER BY date
        `;
        break;
      case '30days':
        sql = `
          SELECT DATE(completed_date) as date, SUM(final_amount) as revenue
          FROM orders 
          WHERE status = 'completed' AND completed_date >= date('now', '-30 days')
          GROUP BY DATE(completed_date)
          ORDER BY date
        `;
        break;
      case 'month':
        sql = `
          SELECT strftime('%Y-%m', completed_date) as month, SUM(final_amount) as revenue
          FROM orders 
          WHERE status = 'completed'
          GROUP BY strftime('%Y-%m', completed_date)
          ORDER BY month DESC
          LIMIT 6
        `;
        break;
      default:
        sql = `
          SELECT DATE(completed_date) as date, SUM(final_amount) as revenue
          FROM orders 
          WHERE status = 'completed' AND completed_date >= date('now', '-7 days')
          GROUP BY DATE(completed_date)
          ORDER BY date
        `;
    }

    db.all(sql, (err, data) => {
      if (err) {
        logger.error(`Sales data error: ${err.message}`);
        return res.status(500).json({ 
          success: false, 
          message: 'Database error' 
        });
      }

      res.json({
        success: true,
        data
      });
    });
  } catch (error) {
    logger.error(`Sales data error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

// Routes
router.get('/stats', authMiddleware(), getDashboardStats);
router.get('/activity', authMiddleware(), getRecentActivity);
router.get('/sales', authMiddleware(['manager']), getSalesData);

module.exports = router;