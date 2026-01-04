const db = require('../config/database');
const logger = require('../utils/logger');
const { generateOrderNumber } = require('../utils/helper');

const getAllPrescriptions = (req, res) => {
  try {
    const { status, customer_id } = req.query;
    const user = req.user;

    let sql = `
      SELECT p.*, u.name as customer_name, u2.name as verifier_name 
      FROM prescriptions p
      LEFT JOIN users u ON p.customer_id = u.id
      LEFT JOIN users u2 ON p.verified_by = u2.id
      WHERE 1=1
    `;
    const params = [];

    // Filter by status
    if (status) {
      sql += ' AND p.status = ?';
      params.push(status);
    }

    // If customer, only show their prescriptions
    if (user.role === 'customer') {
      sql += ' AND p.customer_id = ?';
      params.push(user.userId);
    }

    // If manager/pharmacist viewing customer prescriptions
    if (customer_id && (user.role === 'manager' || user.role === 'pharmacist')) {
      sql += ' AND p.customer_id = ?';
      params.push(customer_id);
    }

    sql += ' ORDER BY p.created_at DESC';

    db.all(sql, params, (err, prescriptions) => {
      if (err) {
        logger.error(`Get prescriptions error: ${err.message}`);
        return res.status(500).json({ 
          success: false, 
          message: 'Database error' 
        });
      }

      res.json({
        success: true,
        count: prescriptions.length,
        prescriptions
      });
    });
  } catch (error) {
    logger.error(`Get prescriptions error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

const getPrescriptionById = (req, res) => {
  try {
    const { id } = req.params;
    const user = req.user;

    db.get(
      `SELECT p.*, u.name as customer_name, u.email as customer_email, u2.name as verifier_name 
       FROM prescriptions p
       LEFT JOIN users u ON p.customer_id = u.id
       LEFT JOIN users u2 ON p.verified_by = u2.id
       WHERE p.id = ?`,
      [id],
      (err, prescription) => {
        if (err) {
          logger.error(`Get prescription error: ${err.message}`);
          return res.status(500).json({ 
            success: false, 
            message: 'Database error' 
          });
        }

        if (!prescription) {
          return res.status(404).json({ 
            success: false, 
            message: 'Prescription not found' 
          });
        }

        // Check permission
        if (user.role === 'customer' && prescription.customer_id !== user.userId) {
          return res.status(403).json({ 
            success: false, 
            message: 'Access denied' 
          });
        }

        res.json({
          success: true,
          prescription
        });
      }
    );
  } catch (error) {
    logger.error(`Get prescription error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

const addPrescription = (req, res) => {
  try {
    const { patient_name, doctor_name, prescription_details, prescribed_date } = req.body;
    const customer_id = req.user.userId;

    if (!patient_name || !doctor_name || !prescription_details) {
      return res.status(400).json({ 
        success: false, 
        message: 'Missing required fields' 
      });
    }

    const status = 'pending';

    db.run(
      `INSERT INTO prescriptions (customer_id, patient_name, doctor_name, prescription_details, prescribed_date, status) 
       VALUES (?, ?, ?, ?, ?, ?)`,
      [customer_id, patient_name, doctor_name, prescription_details, prescribed_date || new Date().toISOString().split('T')[0], status],
      function(err) {
        if (err) {
          logger.error(`Add prescription error: ${err.message}`);
          return res.status(500).json({ 
            success: false, 
            message: 'Failed to add prescription' 
          });
        }

        db.get(
          `SELECT p.*, u.name as customer_name 
           FROM prescriptions p
           LEFT JOIN users u ON p.customer_id = u.id
           WHERE p.id = ?`,
          [this.lastID],
          (err, prescription) => {
            if (err) {
              logger.error(`Get new prescription error: ${err.message}`);
              return res.status(500).json({ 
                success: false, 
                message: 'Prescription added but failed to retrieve' 
              });
            }

            logger.info(`Prescription added: ID ${this.lastID} for customer ${customer_id}`);
            res.status(201).json({
              success: true,
              message: 'Prescription submitted successfully',
              prescription
            });
          }
        );
      }
    );
  } catch (error) {
    logger.error(`Add prescription error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

const verifyPrescription = (req, res) => {
  try {
    const { id } = req.params;
    const pharmacist_id = req.user.userId;
    const { status, notes } = req.body;

    if (!status || !['verified', 'rejected'].includes(status)) {
      return res.status(400).json({ 
        success: false, 
        message: 'Invalid status. Must be "verified" or "rejected"' 
      });
    }

    db.run(
      `UPDATE prescriptions 
       SET status = ?, verified_by = ?, verified_date = CURRENT_TIMESTAMP, notes = COALESCE(?, notes) 
       WHERE id = ? AND status = 'pending'`,
      [status, pharmacist_id, notes, id],
      function(err) {
        if (err) {
          logger.error(`Verify prescription error: ${err.message}`);
          return res.status(500).json({ 
            success: false, 
            message: 'Verification failed' 
          });
        }

        if (this.changes === 0) {
          return res.status(404).json({ 
            success: false, 
            message: 'Prescription not found or already processed' 
          });
        }

        // If verified, create an order automatically
        if (status === 'verified') {
          createOrderFromPrescription(id, pharmacist_id, res);
        } else {
          logger.info(`Prescription rejected: ID ${id} by pharmacist ${pharmacist_id}`);
          res.json({
            success: true,
            message: 'Prescription rejected successfully'
          });
        }
      }
    );
  } catch (error) {
    logger.error(`Verify prescription error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

const createOrderFromPrescription = (prescription_id, pharmacist_id, res) => {
  // Get prescription details
  db.get(
    `SELECT p.*, u.id as customer_id, u.name as customer_name 
     FROM prescriptions p
     JOIN users u ON p.customer_id = u.id
     WHERE p.id = ?`,
    [prescription_id],
    (err, prescription) => {
      if (err) {
        logger.error(`Create order error: ${err.message}`);
        return res.status(500).json({ 
          success: false, 
          message: 'Failed to create order' 
        });
      }

      // For demo, create a simple order
      // In real app, you would extract medicines from prescription details
      const order_number = generateOrderNumber();
      const total_amount = 100.00; // This should be calculated based on medicines
      const tax_amount = total_amount * 0.10;
      const final_amount = total_amount + tax_amount;

      db.run(
        `INSERT INTO orders (order_number, customer_id, prescription_id, total_amount, tax_amount, final_amount, status) 
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [order_number, prescription.customer_id, prescription_id, total_amount, tax_amount, final_amount, 'pending'],
        function(err) {
          if (err) {
            logger.error(`Create order error: ${err.message}`);
            return res.status(500).json({ 
              success: false, 
              message: 'Failed to create order' 
            });
          }

          logger.info(`Order created: ${order_number} from prescription ${prescription_id}`);
          res.json({
            success: true,
            message: 'Prescription verified and order created successfully',
            order: {
              id: this.lastID,
              order_number,
              prescription_id,
              total_amount,
              final_amount
            }
          });
        }
      );
    }
  );
};

const getPendingPrescriptions = (req, res) => {
  try {
    db.all(
      `SELECT p.*, u.name as customer_name 
       FROM prescriptions p
       LEFT JOIN users u ON p.customer_id = u.id
       WHERE p.status = 'pending'
       ORDER BY p.created_at ASC`,
      (err, prescriptions) => {
        if (err) {
          logger.error(`Get pending prescriptions error: ${err.message}`);
          return res.status(500).json({ 
            success: false, 
            message: 'Database error' 
          });
        }

        res.json({
          success: true,
          count: prescriptions.length,
          prescriptions
        });
      }
    );
  } catch (error) {
    logger.error(`Get pending prescriptions error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

module.exports = {
  getAllPrescriptions,
  getPrescriptionById,
  addPrescription,
  verifyPrescription,
  getPendingPrescriptions
};