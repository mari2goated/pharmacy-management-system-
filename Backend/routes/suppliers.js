const express = require('express');
const router = express.Router();
const { authMiddleware } = require('../config/auth');
const db = require('../config/database');
const logger = require('../utils/logger');
const { generateRequestNumber } = require('../utils/helper');

// Get all suppliers
const getAllSuppliers = (req, res) => {
  try {
    const { status } = req.query;

    let sql = 'SELECT * FROM suppliers WHERE 1=1';
    const params = [];

    if (status) {
      sql += ' AND status = ?';
      params.push(status);
    }

    sql += ' ORDER BY company_name';

    db.all(sql, params, (err, suppliers) => {
      if (err) {
        logger.error(`Get suppliers error: ${err.message}`);
        return res.status(500).json({ 
          success: false, 
          message: 'Database error' 
        });
      }

      res.json({
        success: true,
        count: suppliers.length,
        suppliers
      });
    });
  } catch (error) {
    logger.error(`Get suppliers error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

// Get supplier by ID
const getSupplierById = (req, res) => {
  try {
    const { id } = req.params;

    db.get('SELECT * FROM suppliers WHERE id = ?', [id], (err, supplier) => {
      if (err) {
        logger.error(`Get supplier error: ${err.message}`);
        return res.status(500).json({ 
          success: false, 
          message: 'Database error' 
        });
      }

      if (!supplier) {
        return res.status(404).json({ 
          success: false, 
          message: 'Supplier not found' 
        });
      }

      res.json({
        success: true,
        supplier
      });
    });
  } catch (error) {
    logger.error(`Get supplier error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

// Add supplier
const addSupplier = (req, res) => {
  try {
    const { company_name, contact_person, email, phone, address } = req.body;

    if (!company_name || !contact_person || !email || !phone) {
      return res.status(400).json({ 
        success: false, 
        message: 'Missing required fields' 
      });
    }

    db.run(
      `INSERT INTO suppliers (company_name, contact_person, email, phone, address) 
       VALUES (?, ?, ?, ?, ?)`,
      [company_name, contact_person, email, phone, address || null],
      function(err) {
        if (err) {
          logger.error(`Add supplier error: ${err.message}`);
          return res.status(500).json({ 
            success: false, 
            message: 'Failed to add supplier' 
          });
        }

        db.get('SELECT * FROM suppliers WHERE id = ?', [this.lastID], (err, supplier) => {
          if (err) {
            logger.error(`Get new supplier error: ${err.message}`);
            return res.status(500).json({ 
              success: false, 
              message: 'Supplier added but failed to retrieve' 
            });
          }

          logger.info(`Supplier added: ${company_name}`);
          res.status(201).json({
            success: true,
            message: 'Supplier added successfully',
            supplier
          });
        });
      }
    );
  } catch (error) {
    logger.error(`Add supplier error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

// Update supplier
const updateSupplier = (req, res) => {
  try {
    const { id } = req.params;
    const { company_name, contact_person, email, phone, address, status } = req.body;

    const updates = [];
    const params = [];

    if (company_name) {
      updates.push('company_name = ?');
      params.push(company_name);
    }

    if (contact_person) {
      updates.push('contact_person = ?');
      params.push(contact_person);
    }

    if (email) {
      updates.push('email = ?');
      params.push(email);
    }

    if (phone) {
      updates.push('phone = ?');
      params.push(phone);
    }

    if (address !== undefined) {
      updates.push('address = ?');
      params.push(address);
    }

    if (status) {
      updates.push('status = ?');
      params.push(status);
    }

    if (updates.length === 0) {
      return res.status(400).json({ 
        success: false, 
        message: 'No updates provided' 
      });
    }

    params.push(id);

    const sql = `UPDATE suppliers SET ${updates.join(', ')} WHERE id = ?`;

    db.run(sql, params, function(err) {
      if (err) {
        logger.error(`Update supplier error: ${err.message}`);
        return res.status(500).json({ 
          success: false, 
          message: 'Update failed' 
        });
      }

      if (this.changes === 0) {
        return res.status(404).json({ 
          success: false, 
          message: 'Supplier not found' 
        });
      }

      db.get('SELECT * FROM suppliers WHERE id = ?', [id], (err, supplier) => {
        if (err) {
          logger.error(`Get updated supplier error: ${err.message}`);
          return res.status(500).json({ 
            success: false, 
            message: 'Updated but failed to retrieve' 
          });
        }

        logger.info(`Supplier updated: ID ${id}`);
        res.json({
          success: true,
          message: 'Supplier updated successfully',
          supplier
        });
      });
    });
  } catch (error) {
    logger.error(`Update supplier error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

// Delete supplier
const deleteSupplier = (req, res) => {
  try {
    const { id } = req.params;

    db.run('DELETE FROM suppliers WHERE id = ?', [id], function(err) {
      if (err) {
        logger.error(`Delete supplier error: ${err.message}`);
        return res.status(500).json({ 
          success: false, 
          message: 'Delete failed' 
        });
      }

      if (this.changes === 0) {
        return res.status(404).json({ 
          success: false, 
          message: 'Supplier not found' 
        });
      }

      logger.info(`Supplier deleted: ID ${id}`);
      res.json({
        success: true,
        message: 'Supplier deleted successfully'
      });
    });
  } catch (error) {
    logger.error(`Delete supplier error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

// Stock requests
const getStockRequests = (req, res) => {
  try {
    const user = req.user;
    const { status, supplier_id } = req.query;

    let sql = `
      SELECT sr.*, m.name as medicine_name, u.name as requested_by_name, s.company_name
      FROM stock_requests sr
      JOIN medicines m ON sr.medicine_id = m.id
      JOIN users u ON sr.requested_by = u.id
      LEFT JOIN suppliers s ON sr.supplier_id = s.id
      WHERE 1=1
    `;
    const params = [];

    // Filter by supplier for supplier role
    if (user.role === 'supplier') {
      sql += ' AND sr.supplier_id = ?';
      params.push(user.userId);
    }

    if (status) {
      sql += ' AND sr.status = ?';
      params.push(status);
    }

    if (supplier_id && (user.role === 'manager' || user.role === 'pharmacist')) {
      sql += ' AND sr.supplier_id = ?';
      params.push(supplier_id);
    }

    sql += ' ORDER BY sr.requested_date DESC';

    db.all(sql, params, (err, requests) => {
      if (err) {
        logger.error(`Get stock requests error: ${err.message}`);
        return res.status(500).json({ 
          success: false, 
          message: 'Database error' 
        });
      }

      res.json({
        success: true,
        count: requests.length,
        requests
      });
    });
  } catch (error) {
    logger.error(`Get stock requests error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

const createStockRequest = (req, res) => {
  try {
    const { medicine_id, quantity, supplier_id, notes } = req.body;
    const requested_by = req.user.userId;

    if (!medicine_id || !quantity) {
      return res.status(400).json({ 
        success: false, 
        message: 'Medicine ID and quantity required' 
      });
    }

    const request_number = generateRequestNumber();

    db.run(
      `INSERT INTO stock_requests (request_number, medicine_id, requested_by, supplier_id, quantity, notes) 
       VALUES (?, ?, ?, ?, ?, ?)`,
      [request_number, medicine_id, requested_by, supplier_id || null, quantity, notes || null],
      function(err) {
        if (err) {
          logger.error(`Create stock request error: ${err.message}`);
          return res.status(500).json({ 
            success: false, 
            message: 'Failed to create stock request' 
          });
        }

        db.get(
          `SELECT sr.*, m.name as medicine_name, u.name as requested_by_name 
           FROM stock_requests sr
           JOIN medicines m ON sr.medicine_id = m.id
           JOIN users u ON sr.requested_by = u.id
           WHERE sr.id = ?`,
          [this.lastID],
          (err, request) => {
            if (err) {
              logger.error(`Get new request error: ${err.message}`);
              return res.status(500).json({ 
                success: false, 
                message: 'Request created but failed to retrieve' 
              });
            }

            logger.info(`Stock request created: ${request_number}`);
            res.status(201).json({
              success: true,
              message: 'Stock request created successfully',
              request
            });
          }
        );
      }
    );
  } catch (error) {
    logger.error(`Create stock request error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

const updateStockRequest = (req, res) => {
  try {
    const { id } = req.params;
    const user = req.user;
    const { status, supplier_id, expected_delivery, notes } = req.body;

    // Authorization check
    if (user.role === 'supplier') {
      // Supplier can only update status to 'ordered' or 'delivered'
      if (!status || !['ordered', 'delivered'].includes(status)) {
        return res.status(400).json({ 
          success: false, 
          message: 'Suppliers can only update status to "ordered" or "delivered"' 
        });
      }
    }

    const updates = [];
    const params = [];

    if (status) {
      updates.push('status = ?');
      params.push(status);

      if (status === 'approved' && user.role === 'manager') {
        updates.push('approved_date = CURRENT_TIMESTAMP');
      }
    }

    if (supplier_id && (user.role === 'manager' || user.role === 'pharmacist')) {
      updates.push('supplier_id = ?');
      params.push(supplier_id);
    }

    if (expected_delivery) {
      updates.push('expected_delivery = ?');
      params.push(expected_delivery);
    }

    if (notes !== undefined) {
      updates.push('notes = ?');
      params.push(notes);
    }

    if (updates.length === 0) {
      return res.status(400).json({ 
        success: false, 
        message: 'No updates provided' 
      });
    }

    params.push(id);

    // Add authorization check in WHERE clause
    if (user.role === 'supplier') {
      updates.push('supplier_id = ?');
      params.push(user.userId);
    }

    const sql = `UPDATE stock_requests SET ${updates.join(', ')} WHERE id = ?`;

    db.run(sql, params, function(err) {
      if (err) {
        logger.error(`Update stock request error: ${err.message}`);
        return res.status(500).json({ 
          success: false, 
          message: 'Update failed' 
        });
      }

      if (this.changes === 0) {
        return res.status(404).json({ 
          success: false, 
          message: 'Stock request not found or unauthorized' 
        });
      }

      logger.info(`Stock request updated: ID ${id} by user ${user.userId}`);
      res.json({
        success: true,
        message: 'Stock request updated successfully'
      });
    });
  } catch (error) {
    logger.error(`Update stock request error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

// Deliveries
const getDeliveries = (req, res) => {
  try {
    const user = req.user;
    const { status, supplier_id } = req.query;

    let sql = `
      SELECT d.*, sr.request_number, m.name as medicine_name, s.company_name
      FROM deliveries d
      JOIN stock_requests sr ON d.request_id = sr.id
      JOIN medicines m ON sr.medicine_id = m.id
      JOIN suppliers s ON d.supplier_id = s.id
      WHERE 1=1
    `;
    const params = [];

    // Filter by supplier for supplier role
    if (user.role === 'supplier') {
      sql += ' AND d.supplier_id = ?';
      params.push(user.userId);
    }

    if (status) {
      sql += ' AND d.status = ?';
      params.push(status);
    }

    if (supplier_id && (user.role === 'manager' || user.role === 'pharmacist')) {
      sql += ' AND d.supplier_id = ?';
      params.push(supplier_id);
    }

    sql += ' ORDER BY d.delivery_date DESC';

    db.all(sql, params, (err, deliveries) => {
      if (err) {
        logger.error(`Get deliveries error: ${err.message}`);
        return res.status(500).json({ 
          success: false, 
          message: 'Database error' 
        });
      }

      res.json({
        success: true,
        count: deliveries.length,
        deliveries
      });
    });
  } catch (error) {
    logger.error(`Get deliveries error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

const createDelivery = (req, res) => {
  try {
    const { request_id, delivery_date, driver_name, vehicle_number, notes } = req.body;
    const user = req.user;

    if (!request_id || !delivery_date) {
      return res.status(400).json({ 
        success: false, 
        message: 'Request ID and delivery date required' 
      });
    }

    // Check if user is supplier or manager
    if (user.role !== 'supplier' && user.role !== 'manager') {
      return res.status(403).json({ 
        success: false, 
        message: 'Only suppliers and managers can create deliveries' 
      });
    }

    const delivery_number = `DEL-${Date.now()}`;
    const supplier_id = user.role === 'supplier' ? user.userId : req.body.supplier_id;

    if (!supplier_id) {
      return res.status(400).json({ 
        success: false, 
        message: 'Supplier ID required' 
      });
    }

    db.run(
      `INSERT INTO deliveries (delivery_number, request_id, supplier_id, delivery_date, driver_name, vehicle_number, notes) 
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [delivery_number, request_id, supplier_id, delivery_date, driver_name || null, vehicle_number || null, notes || null],
      function(err) {
        if (err) {
          logger.error(`Create delivery error: ${err.message}`);
          return res.status(500).json({ 
            success: false, 
            message: 'Failed to create delivery' 
          });
        }

        // Update stock request status
        db.run(
          'UPDATE stock_requests SET status = ? WHERE id = ?',
          ['ordered', request_id],
          (err) => {
            if (err) {
              logger.error(`Update stock request error: ${err.message}`);
            }

            logger.info(`Delivery created: ${delivery_number} for request ${request_id}`);
            res.status(201).json({
              success: true,
              message: 'Delivery scheduled successfully',
              delivery: {
                id: this.lastID,
                delivery_number,
                request_id,
                delivery_date
              }
            });
          }
        );
      }
    );
  } catch (error) {
    logger.error(`Create delivery error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

const updateDelivery = (req, res) => {
  try {
    const { id } = req.params;
    const user = req.user;
    const { status, received_date, driver_name, vehicle_number, notes } = req.body;

    const updates = [];
    const params = [];

    if (status) {
      updates.push('status = ?');
      params.push(status);
    }

    if (received_date) {
      updates.push('received_date = ?');
      params.push(received_date);

      // If received, update stock and stock request
      if (status === 'delivered') {
        // Get medicine from request
        db.get(
          `SELECT sr.medicine_id, sr.quantity 
           FROM deliveries d
           JOIN stock_requests sr ON d.request_id = sr.id
           WHERE d.id = ?`,
          [id],
          (err, result) => {
            if (!err && result) {
              // Update medicine stock
              db.run(
                'UPDATE medicines SET stock = stock + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
                [result.quantity, result.medicine_id]
              );

              // Update stock request status
              db.run(
                'UPDATE stock_requests SET status = ? WHERE id = (SELECT request_id FROM deliveries WHERE id = ?)',
                ['delivered', id]
              );
            }
          }
        );
      }
    }

    if (driver_name !== undefined) {
      updates.push('driver_name = ?');
      params.push(driver_name);
    }

    if (vehicle_number !== undefined) {
      updates.push('vehicle_number = ?');
      params.push(vehicle_number);
    }

    if (notes !== undefined) {
      updates.push('notes = ?');
      params.push(notes);
    }

    if (updates.length === 0) {
      return res.status(400).json({ 
        success: false, 
        message: 'No updates provided' 
      });
    }

    // Add authorization check
    if (user.role === 'supplier') {
      updates.push('supplier_id = ?');
      params.push(user.userId);
    }

    params.push(id);

    const sql = `UPDATE deliveries SET ${updates.join(', ')} WHERE id = ?`;

    db.run(sql, params, function(err) {
      if (err) {
        logger.error(`Update delivery error: ${err.message}`);
        return res.status(500).json({ 
          success: false, 
          message: 'Update failed' 
        });
      }

      if (this.changes === 0) {
        return res.status(404).json({ 
          success: false, 
          message: 'Delivery not found or unauthorized' 
        });
      }

      logger.info(`Delivery updated: ID ${id}`);
      res.json({
        success: true,
        message: 'Delivery updated successfully'
      });
    });
  } catch (error) {
    logger.error(`Update delivery error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

// Routes
router.get('/', authMiddleware(['manager', 'pharmacist']), getAllSuppliers);
router.get('/:id', authMiddleware(['manager', 'pharmacist']), getSupplierById);
router.post('/', authMiddleware(['manager']), addSupplier);
router.put('/:id', authMiddleware(['manager']), updateSupplier);
router.delete('/:id', authMiddleware(['manager']), deleteSupplier);

// Stock requests
router.get('/requests/all', authMiddleware(['manager', 'pharmacist', 'supplier']), getStockRequests);
router.post('/requests', authMiddleware(['manager', 'pharmacist']), createStockRequest);
router.put('/requests/:id', authMiddleware(['manager', 'pharmacist', 'supplier']), updateStockRequest);

// Deliveries
router.get('/deliveries/all', authMiddleware(['manager', 'pharmacist', 'supplier']), getDeliveries);
router.post('/deliveries', authMiddleware(['manager', 'supplier']), createDelivery);
router.put('/deliveries/:id', authMiddleware(['manager', 'supplier']), updateDelivery);

module.exports = router;