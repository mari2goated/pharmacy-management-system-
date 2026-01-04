const express = require('express');
const router = express.Router();
const { authMiddleware } = require('../config/auth');
const db = require('../config/database');
const logger = require('../utils/logger');
const { generateOrderNumber, generateReceiptNumber, calculateTax } = require('../utils/helper');

// Get all orders (with filters)
const getAllOrders = (req, res) => {
  try {
    const { status, customer_id, start_date, end_date } = req.query;
    const user = req.user;

    let sql = `
      SELECT o.*, u.name as customer_name, u2.name as cashier_name, p.patient_name
      FROM orders o
      LEFT JOIN users u ON o.customer_id = u.id
      LEFT JOIN users u2 ON o.cashier_id = u2.id
      LEFT JOIN prescriptions p ON o.prescription_id = p.id
      WHERE 1=1
    `;
    const params = [];

    // Apply filters based on user role
    if (user.role === 'customer') {
      sql += ' AND o.customer_id = ?';
      params.push(user.userId);
    } else if (customer_id) {
      sql += ' AND o.customer_id = ?';
      params.push(customer_id);
    }

    if (status) {
      sql += ' AND o.status = ?';
      params.push(status);
    }

    if (start_date) {
      sql += ' AND DATE(o.created_at) >= ?';
      params.push(start_date);
    }

    if (end_date) {
      sql += ' AND DATE(o.created_at) <= ?';
      params.push(end_date);
    }

    sql += ' ORDER BY o.created_at DESC';

    db.all(sql, params, (err, orders) => {
      if (err) {
        logger.error(`Get orders error: ${err.message}`);
        return res.status(500).json({ 
          success: false, 
          message: 'Database error' 
        });
      }

      // Get order items for each order
      const ordersWithItems = [];
      let processed = 0;

      if (orders.length === 0) {
        return res.json({
          success: true,
          count: 0,
          orders: []
        });
      }

      orders.forEach(order => {
        db.all(
          `SELECT oi.*, m.name as medicine_name, m.category
           FROM order_items oi
           LEFT JOIN medicines m ON oi.medicine_id = m.id
           WHERE oi.order_id = ?
           ORDER BY oi.id`,
          [order.id],
          (err, items) => {
            if (err) {
              logger.error(`Get order items error: ${err.message}`);
            }

            ordersWithItems.push({
              ...order,
              items: items || []
            });

            processed++;
            
            if (processed === orders.length) {
              res.json({
                success: true,
                count: ordersWithItems.length,
                orders: ordersWithItems
              });
            }
          }
        );
      });
    });
  } catch (error) {
    logger.error(`Get orders error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

// Get order by ID
const getOrderById = (req, res) => {
  try {
    const { id } = req.params;
    const user = req.user;

    db.get(
      `SELECT o.*, u.name as customer_name, u.email as customer_email, 
              u2.name as cashier_name, p.patient_name, p.doctor_name
       FROM orders o
       LEFT JOIN users u ON o.customer_id = u.id
       LEFT JOIN users u2 ON o.cashier_id = u2.id
       LEFT JOIN prescriptions p ON o.prescription_id = p.id
       WHERE o.id = ?`,
      [id],
      (err, order) => {
        if (err) {
          logger.error(`Get order error: ${err.message}`);
          return res.status(500).json({ 
            success: false, 
            message: 'Database error' 
          });
        }

        if (!order) {
          return res.status(404).json({ 
            success: false, 
            message: 'Order not found' 
          });
        }

        // Check permission for customers
        if (user.role === 'customer' && order.customer_id !== user.userId) {
          return res.status(403).json({ 
            success: false, 
            message: 'Access denied' 
          });
        }

        // Get order items
        db.all(
          `SELECT oi.*, m.name as medicine_name, m.category, m.price as unit_price
           FROM order_items oi
           LEFT JOIN medicines m ON oi.medicine_id = m.id
           WHERE oi.order_id = ?
           ORDER BY oi.id`,
          [id],
          (err, items) => {
            if (err) {
              logger.error(`Get order items error: ${err.message}`);
              return res.status(500).json({ 
                success: false, 
                message: 'Database error' 
              });
            }

            res.json({
              success: true,
              order: {
                ...order,
                items: items || []
              }
            });
          }
        );
      }
    );
  } catch (error) {
    logger.error(`Get order error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

// Create order from cart
const createOrder = (req, res) => {
  try {
    const user = req.user;
    const { items, payment_method, notes } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No items in order'
      });
    }

    // Helper to get medicine by id as a Promise
    const getMedicine = (id) => new Promise((resolve, reject) => {
      db.get('SELECT * FROM medicines WHERE id = ?', [id], (err, row) => {
        if (err) return reject(err);
        resolve(row);
      });
    });

    // Validate items and compute totals
    Promise.all(items.map(it => getMedicine(it.medicine_id)))
      .then(meds => {
        // validate
        for (let i = 0; i < items.length; i++) {
          const it = items[i];
          const med = meds[i];
          if (!med) {
            return res.status(400).json({ success: false, message: `Medicine not found: ${it.medicine_id}` });
          }
          if (med.stock < it.quantity) {
            return res.status(400).json({ success: false, message: `Insufficient stock for ${med.name}` });
          }
        }

        // All valid - compute totals
        let total_amount = 0;
        const orderItems = items.map((it, idx) => {
          const med = meds[idx];
          const itemTotal = med.price * it.quantity;
          total_amount += itemTotal;
          return {
            medicine_id: it.medicine_id,
            quantity: it.quantity,
            unit_price: med.price,
            total_price: itemTotal,
            medicine_name: med.name
          };
        });

        const tax_amount = calculateTax(total_amount);
        const final_amount = total_amount + tax_amount;
        const order_number = generateOrderNumber();

        // Begin transaction and insert order + items
        db.serialize(() => {
          db.run('BEGIN TRANSACTION');

          db.run(
            `INSERT INTO orders (order_number, customer_id, total_amount, tax_amount, final_amount, payment_method, notes) 
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [order_number, user.userId, total_amount, tax_amount, final_amount, payment_method, notes],
            function(err) {
              if (err) {
                db.run('ROLLBACK');
                logger.error(`Create order error: ${err.message}`);
                return res.status(500).json({ success: false, message: 'Failed to create order' });
              }

              const orderId = this.lastID;

              // Insert order items sequentially
              const insertItemPromises = orderItems.map(itemData => new Promise((resolve, reject) => {
                db.run(
                  `INSERT INTO order_items (order_id, medicine_id, quantity, unit_price, total_price) VALUES (?, ?, ?, ?, ?)`,
                  [orderId, itemData.medicine_id, itemData.quantity, itemData.unit_price, itemData.total_price],
                  function(err) {
                    if (err) return reject(err);
                    resolve();
                  }
                );
              }));

              Promise.all(insertItemPromises)
                .then(() => {
                  // Update stock for each medicine
                  const stockUpdatePromises = orderItems.map(it => new Promise((resolve, reject) => {
                    db.run(
                      'UPDATE medicines SET stock = stock - ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
                      [it.quantity, it.medicine_id],
                      function(err) {
                        if (err) return reject(err);
                        resolve();
                      }
                    );
                  }));

                  Promise.all(stockUpdatePromises)
                    .then(() => {
                      // Clear user's cart
                      db.run('DELETE FROM cart WHERE user_id = ?', [user.userId], (err) => {
                        if (err) {
                          db.run('ROLLBACK');
                          logger.error(`Clear cart error: ${err.message}`);
                          return res.status(500).json({ success: false, message: 'Order created but failed to clear cart' });
                        }

                        // Create a prescription record so pharmacists see it
                        db.get('SELECT name FROM users WHERE id = ?', [user.userId], (err, userRow) => {
                          const patient_name = (userRow && userRow.name) || 'Customer';
                          const prescription_details = JSON.stringify(orderItems.map(i => ({ medicine_id: i.medicine_id, name: i.medicine_name, quantity: i.quantity })));

                          db.run(
                            `INSERT INTO prescriptions (customer_id, patient_name, doctor_name, prescription_details, prescribed_date, status) VALUES (?, ?, ?, ?, ?, ?)`,
                            [user.userId, patient_name, '', prescription_details, new Date().toISOString().split('T')[0], 'pending'],
                            function(err) {
                              if (err) {
                                logger.error(`Create prescription error: ${err.message}`);
                                // Proceed even if prescription creation fails
                              }

                              const prescriptionId = this && this.lastID ? this.lastID : null;

                              // Link prescription to order if created
                              if (prescriptionId) {
                                db.run('UPDATE orders SET prescription_id = ? WHERE id = ?', [prescriptionId, orderId], (err) => {
                                  if (err) logger.error(`Failed to link prescription to order: ${err.message}`);
                                });
                              }

                              // Commit transaction
                              db.run('COMMIT', (err) => {
                                if (err) {
                                  db.run('ROLLBACK');
                                  logger.error(`Commit error: ${err.message}`);
                                  return res.status(500).json({ success: false, message: 'Transaction failed' });
                                }

                                logger.info(`Order created: ${order_number} for customer ${user.userId}`);
                                return res.status(201).json({
                                  success: true,
                                  message: 'Order created successfully',
                                  order: {
                                    id: orderId,
                                    order_number,
                                    total_amount,
                                    tax_amount,
                                    final_amount,
                                    status: 'pending',
                                    prescription_id: prescriptionId || null
                                  }
                                });
                              });
                            }
                          );
                        });
                      });
                    })
                    .catch(err => {
                      db.run('ROLLBACK');
                      logger.error(`Update stock error: ${err.message}`);
                      return res.status(500).json({ success: false, message: 'Failed to update stock' });
                    });
                })
                .catch(err => {
                  db.run('ROLLBACK');
                  logger.error(`Insert order item error: ${err.message}`);
                  return res.status(500).json({ success: false, message: 'Failed to add order items' });
                });
            }
          );
        });
      })
      .catch(err => {
        logger.error(`Validate medicines error: ${err.message}`);
        return res.status(500).json({ success: false, message: 'Server error' });
      });
  } catch (error) {
    logger.error(`Create order error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

// Process payment (cashier)
const processPayment = (req, res) => {
  try {
    const { id } = req.params;
    const cashier_id = req.user.userId;
    const { payment_method, payment_status, amount_paid } = req.body;

    if (!payment_method || !payment_status) {
      return res.status(400).json({ 
        success: false, 
        message: 'Payment method and status required' 
      });
    }

    db.run(
      `UPDATE orders 
       SET status = 'completed', payment_method = ?, payment_status = ?, cashier_id = ?, completed_date = CURRENT_TIMESTAMP 
       WHERE id = ? AND status = 'pending'`,
      [payment_method, payment_status, cashier_id, id],
      function(err) {
        if (err) {
          logger.error(`Process payment error: ${err.message}`);
          return res.status(500).json({ 
            success: false, 
            message: 'Payment processing failed' 
          });
        }

        if (this.changes === 0) {
          return res.status(404).json({ 
            success: false, 
            message: 'Order not found or already processed' 
          });
        }

        // Create transaction record
        const transaction_number = generateReceiptNumber();
        db.run(
          `INSERT INTO transactions (transaction_number, order_id, amount, payment_method, status) 
           VALUES (?, ?, (SELECT final_amount FROM orders WHERE id = ?), ?, ?)`,
          [transaction_number, id, id, payment_method, 'success'],
          (err) => {
            if (err) {
              logger.error(`Create transaction error: ${err.message}`);
              // Still return success since order is updated
            }

            logger.info(`Payment processed for order ${id} by cashier ${cashier_id}`);
            res.json({
              success: true,
              message: 'Payment processed successfully',
              receipt_number: transaction_number
            });
          }
        );
      }
    );
  } catch (error) {
    logger.error(`Process payment error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

// Get pending orders (cashier)
const getPendingOrders = (req, res) => {
  try {
    db.all(
      `SELECT o.*, u.name as customer_name 
       FROM orders o
       LEFT JOIN users u ON o.customer_id = u.id
       WHERE o.status = 'pending'
       ORDER BY o.created_at ASC`,
      (err, orders) => {
        if (err) {
          logger.error(`Get pending orders error: ${err.message}`);
          return res.status(500).json({ 
            success: false, 
            message: 'Database error' 
          });
        }

        res.json({
          success: true,
          count: orders.length,
          orders
        });
      }
    );
  } catch (error) {
    logger.error(`Get pending orders error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

// Cart operations
const getCart = (req, res) => {
  try {
    const user = req.user;

    db.all(
      `SELECT c.*, m.name, m.price, m.stock, m.category 
       FROM cart c
       LEFT JOIN medicines m ON c.medicine_id = m.id
       WHERE c.user_id = ?`,
      [user.userId],
      (err, cartItems) => {
        if (err) {
          logger.error(`Get cart error: ${err.message}`);
          return res.status(500).json({ 
            success: false, 
            message: 'Database error' 
          });
        }

        res.json({
          success: true,
          cart: cartItems
        });
      }
    );
  } catch (error) {
    logger.error(`Get cart error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

const addToCart = (req, res) => {
  try {
    const user = req.user;
    const { medicine_id, quantity = 1 } = req.body;

    if (!medicine_id) {
      return res.status(400).json({ 
        success: false, 
        message: 'Medicine ID required' 
      });
    }

    // Check if medicine exists and has stock
    db.get('SELECT * FROM medicines WHERE id = ?', [medicine_id], (err, medicine) => {
      if (err || !medicine) {
        return res.status(404).json({ 
          success: false, 
          message: 'Medicine not found' 
        });
      }

      if (medicine.stock < quantity) {
        return res.status(400).json({ 
          success: false, 
          message: 'Insufficient stock' 
        });
      }

      // Check if already in cart
      db.get(
        'SELECT * FROM cart WHERE user_id = ? AND medicine_id = ?',
        [user.userId, medicine_id],
        (err, existing) => {
          if (err) {
            logger.error(`Check cart error: ${err.message}`);
            return res.status(500).json({ 
              success: false, 
              message: 'Database error' 
            });
          }

          if (existing) {
            // Update quantity
            const newQuantity = existing.quantity + quantity;
            if (medicine.stock < newQuantity) {
              return res.status(400).json({ 
                success: false, 
                message: 'Cannot add more than available stock' 
              });
            }

            db.run(
              'UPDATE cart SET quantity = ? WHERE id = ?',
              [newQuantity, existing.id],
              function(err) {
                if (err) {
                  logger.error(`Update cart error: ${err.message}`);
                  return res.status(500).json({ 
                    success: false, 
                    message: 'Failed to update cart' 
                  });
                }

                res.json({
                  success: true,
                  message: 'Cart updated successfully'
                });
              }
            );
          } else {
            // Add new item
            db.run(
              'INSERT INTO cart (user_id, medicine_id, quantity) VALUES (?, ?, ?)',
              [user.userId, medicine_id, quantity],
              function(err) {
                if (err) {
                  logger.error(`Add to cart error: ${err.message}`);
                  return res.status(500).json({ 
                    success: false, 
                    message: 'Failed to add to cart' 
                  });
                }

                res.status(201).json({
                  success: true,
                  message: 'Added to cart successfully'
                });
              }
            );
          }
        }
      );
    });
  } catch (error) {
    logger.error(`Add to cart error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

const removeFromCart = (req, res) => {
  try {
    const user = req.user;
    const { medicine_id } = req.params;

    db.run(
      'DELETE FROM cart WHERE user_id = ? AND medicine_id = ?',
      [user.userId, medicine_id],
      function(err) {
        if (err) {
          logger.error(`Remove from cart error: ${err.message}`);
          return res.status(500).json({ 
            success: false, 
            message: 'Failed to remove from cart' 
          });
        }

        if (this.changes === 0) {
          return res.status(404).json({ 
            success: false, 
            message: 'Item not found in cart' 
          });
        }

        res.json({
          success: true,
          message: 'Removed from cart successfully'
        });
      }
    );
  } catch (error) {
    logger.error(`Remove from cart error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

const updateCartItem = (req, res) => {
  try {
    const user = req.user;
    const { medicine_id } = req.params;
    const { quantity } = req.body;

    if (quantity === undefined || quantity < 0) {
      return res.status(400).json({ 
        success: false, 
        message: 'Valid quantity required' 
      });
    }

    if (quantity === 0) {
      return removeFromCart(req, res);
    }

    // Check stock
    db.get('SELECT stock FROM medicines WHERE id = ?', [medicine_id], (err, medicine) => {
      if (err || !medicine) {
        return res.status(404).json({ 
          success: false, 
          message: 'Medicine not found' 
        });
      }

      if (medicine.stock < quantity) {
        return res.status(400).json({ 
          success: false, 
          message: 'Insufficient stock' 
        });
      }

      db.run(
        'UPDATE cart SET quantity = ? WHERE user_id = ? AND medicine_id = ?',
        [quantity, user.userId, medicine_id],
        function(err) {
          if (err) {
            logger.error(`Update cart item error: ${err.message}`);
            return res.status(500).json({ 
              success: false, 
              message: 'Failed to update cart' 
            });
          }

          if (this.changes === 0) {
            return res.status(404).json({ 
              success: false, 
              message: 'Item not found in cart' 
            });
          }

          res.json({
            success: true,
            message: 'Cart updated successfully'
          });
        }
      );
    });
  } catch (error) {
    logger.error(`Update cart item error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

// Routes
router.get('/', authMiddleware(['customer', 'cashier', 'manager', 'pharmacist']), getAllOrders);
router.get('/pending', authMiddleware(['cashier', 'manager']), getPendingOrders);
router.get('/:id', authMiddleware(['customer', 'cashier', 'manager', 'pharmacist']), getOrderById);
router.post('/', authMiddleware(['customer']), createOrder);
router.post('/:id/payment', authMiddleware(['cashier']), processPayment);

// Cart routes
router.get('/cart/items', authMiddleware(['customer']), getCart);
router.post('/cart/items', authMiddleware(['customer']), addToCart);
router.put('/cart/items/:medicine_id', authMiddleware(['customer']), updateCartItem);
router.delete('/cart/items/:medicine_id', authMiddleware(['customer']), removeFromCart);

module.exports = router;