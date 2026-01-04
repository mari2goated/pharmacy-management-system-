const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

/// Middleware
app.use(cors({
  origin: true,  // Allows all origins
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(morgan('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Simple database connection
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const db = new sqlite3.Database(path.join(__dirname, './database/pharmacy.db'));

// Make db available globally
global.db = db;

// Use JWT-based auth middleware from config
const { authMiddleware } = require('./auth');

// Health check
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    message: 'Pharmacy Management API is running',
    timestamp: new Date().toISOString()
  });
});

// Mount modular routes (auth register/login, profile)
const authRoutes = require('./routes/auth');
app.use('/api/auth', authRoutes);


// Auth routes
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  
  if (!email || !password) {
    return res.status(400).json({ success: false, message: 'Email and password required' });
  }
  
  db.get('SELECT * FROM users WHERE email = ?', [email], (err, user) => {
    if (err) {
      return res.status(500).json({ success: false, message: 'Database error' });
    }
    
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }
    
    // For demo, accept any password
    // In production, use bcrypt to compare passwords
    const { password: _, ...userWithoutPassword } = user;
    
    // Generate a simple token (user's email for demo)
    const token = user.email;
    
    res.json({
      success: true,
      message: 'Login successful',
      user: userWithoutPassword,
      token
    });
  });
});

// Get all medicines
app.get('/api/medicines', (req, res) => {
  const { category, search, inStock } = req.query;
  let sql = 'SELECT * FROM medicines WHERE 1=1';
  const params = [];

  if (category) {
    sql += ' AND category = ?';
    params.push(category);
  }

  if (search) {
    sql += ' AND (name LIKE ? OR description LIKE ? OR manufacturer LIKE ?)';
    const searchTerm = `%${search}%`;
    params.push(searchTerm, searchTerm, searchTerm);
  }

  if (inStock === 'true') {
    sql += ' AND stock > 0';
  }

  sql += ' ORDER BY name';

  db.all(sql, params, (err, medicines) => {
    if (err) {
      console.error('Database error:', err);
      return res.status(500).json({ success: false, message: 'Database error' });
    }

    res.json({
      success: true,
      count: medicines.length,
      medicines
    });
  });
});

// Get medicine by ID
app.get('/api/medicines/:id', (req, res) => {
  const { id } = req.params;

  db.get('SELECT * FROM medicines WHERE id = ?', [id], (err, medicine) => {
    if (err) {
      return res.status(500).json({ success: false, message: 'Database error' });
    }

    if (!medicine) {
      return res.status(404).json({ success: false, message: 'Medicine not found' });
    }

    res.json({
      success: true,
      medicine
    });
  });
});

// Get medicine categories
app.get('/api/medicines/categories', (req, res) => {
  db.all('SELECT DISTINCT category FROM medicines ORDER BY category', (err, categories) => {
    if (err) {
      return res.status(500).json({ success: false, message: 'Database error' });
    }

    res.json({
      success: true,
      categories: categories.map(c => c.category)
    });
  });
});

// Get low stock medicines
app.get('/api/medicines/low-stock', authMiddleware(), (req, res) => {
  db.all('SELECT * FROM medicines WHERE stock < min_stock ORDER BY stock ASC', (err, medicines) => {
    if (err) {
      return res.status(500).json({ success: false, message: 'Database error' });
    }

    res.json({
      success: true,
      count: medicines.length,
      medicines
    });
  });
});

// Add medicine (manager/pharmacist only)
app.post('/api/medicines', authMiddleware(), (req, res) => {
  const { name, description, category, price, stock, min_stock, manufacturer, expiry_date } = req.body;
  const user = req.user;

  // Check role
  if (!['manager', 'pharmacist'].includes(user.role)) {
    return res.status(403).json({ success: false, message: 'Insufficient permissions' });
  }

  if (!name || !category || !price || stock === undefined) {
    return res.status(400).json({ success: false, message: 'Missing required fields' });
  }

  const status = stock === 0 ? 'out-of-stock' : stock < (min_stock || 20) ? 'low-stock' : 'in-stock';

  db.run(
    `INSERT INTO medicines (name, description, category, price, stock, min_stock, manufacturer, expiry_date, status) 
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [name, description, category, price, stock, min_stock || 20, manufacturer, expiry_date, status],
    function(err) {
      if (err) {
        console.error('Add medicine error:', err);
        return res.status(500).json({ success: false, message: 'Failed to add medicine' });
      }

      db.get('SELECT * FROM medicines WHERE id = ?', [this.lastID], (err, medicine) => {
        if (err) {
          return res.status(500).json({ success: false, message: 'Medicine added but failed to retrieve' });
        }

        res.status(201).json({
          success: true,
          message: 'Medicine added successfully',
          medicine
        });
      });
    }
  );
});

// Update medicine
app.put('/api/medicines/:id', authMiddleware(), (req, res) => {
  const { id } = req.params;
  const { name, description, category, price, stock, min_stock, manufacturer, expiry_date } = req.body;
  const user = req.user;

  // Check role
  if (!['manager', 'pharmacist'].includes(user.role)) {
    return res.status(403).json({ success: false, message: 'Insufficient permissions' });
  }

  const updates = [];
  const params = [];

  if (name) {
    updates.push('name = ?');
    params.push(name);
  }

  if (description !== undefined) {
    updates.push('description = ?');
    params.push(description);
  }

  if (category) {
    updates.push('category = ?');
    params.push(category);
  }

  if (price !== undefined) {
    updates.push('price = ?');
    params.push(price);
  }

  if (stock !== undefined) {
    updates.push('stock = ?');
    params.push(stock);
  }

  if (min_stock !== undefined) {
    updates.push('min_stock = ?');
    params.push(min_stock);
  }

  if (manufacturer !== undefined) {
    updates.push('manufacturer = ?');
    params.push(manufacturer);
  }

  if (expiry_date !== undefined) {
    updates.push('expiry_date = ?');
    params.push(expiry_date);
  }

  if (updates.length === 0) {
    return res.status(400).json({ success: false, message: 'No updates provided' });
  }

  // Update status based on stock
  updates.push(`status = CASE 
    WHEN stock = 0 THEN 'out-of-stock' 
    WHEN stock < min_stock THEN 'low-stock' 
    ELSE 'in-stock' 
  END`);

  updates.push('updated_at = CURRENT_TIMESTAMP');
  params.push(id);

  const sql = `UPDATE medicines SET ${updates.join(', ')} WHERE id = ?`;

  db.run(sql, params, function(err) {
    if (err) {
      console.error('Update medicine error:', err);
      return res.status(500).json({ success: false, message: 'Update failed' });
    }

    if (this.changes === 0) {
      return res.status(404).json({ success: false, message: 'Medicine not found' });
    }

    db.get('SELECT * FROM medicines WHERE id = ?', [id], (err, medicine) => {
      if (err) {
        return res.status(500).json({ success: false, message: 'Updated but failed to retrieve' });
      }

      res.json({
        success: true,
        message: 'Medicine updated successfully',
        medicine
      });
    });
  });
});

// Delete medicine
app.delete('/api/medicines/:id', authMiddleware(), (req, res) => {
  const { id } = req.params;
  const user = req.user;

  // Only manager can delete
  if (user.role !== 'manager') {
    return res.status(403).json({ success: false, message: 'Only managers can delete medicines' });
  }

  db.run('DELETE FROM medicines WHERE id = ?', [id], function(err) {
    if (err) {
      console.error('Delete medicine error:', err);
      return res.status(500).json({ success: false, message: 'Delete failed' });
    }

    if (this.changes === 0) {
      return res.status(404).json({ success: false, message: 'Medicine not found' });
    }

    res.json({
      success: true,
      message: 'Medicine deleted successfully'
    });
  });
});

// Get all prescriptions
app.get('/api/prescriptions', authMiddleware(), (req, res) => {
  const { status } = req.query;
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
    params.push(user.id);
  }

  sql += ' ORDER BY p.created_at DESC';

  db.all(sql, params, (err, prescriptions) => {
    if (err) {
      console.error('Get prescriptions error:', err);
      return res.status(500).json({ success: false, message: 'Database error' });
    }

    res.json({
      success: true,
      count: prescriptions.length,
      prescriptions
    });
  });
});

// Get pending prescriptions
app.get('/api/prescriptions/pending', authMiddleware(), (req, res) => {
  const user = req.user;

  // Only pharmacist and manager can see pending prescriptions
  if (!['pharmacist', 'manager'].includes(user.role)) {
    return res.status(403).json({ success: false, message: 'Insufficient permissions' });
  }

  db.all(
    `SELECT p.*, u.name as customer_name 
     FROM prescriptions p
     LEFT JOIN users u ON p.customer_id = u.id
     WHERE p.status = 'pending'
     ORDER BY p.created_at ASC`,
    (err, prescriptions) => {
      if (err) {
        console.error('Get pending prescriptions error:', err);
        return res.status(500).json({ success: false, message: 'Database error' });
      }

      res.json({
        success: true,
        count: prescriptions.length,
        prescriptions
      });
    }
  );
});

// Get prescription by ID
app.get('/api/prescriptions/:id', authMiddleware(), (req, res) => {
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
        console.error('Get prescription error:', err);
        return res.status(500).json({ success: false, message: 'Database error' });
      }

      if (!prescription) {
        return res.status(404).json({ success: false, message: 'Prescription not found' });
      }

      // Check permission
      if (user.role === 'customer' && prescription.customer_id !== user.id) {
        return res.status(403).json({ success: false, message: 'Access denied' });
      }

      res.json({
        success: true,
        prescription
      });
    }
  );
});

// Add prescription (customer only)
app.post('/api/prescriptions', authMiddleware(), (req, res) => {
  const { patient_name, doctor_name, prescription_details, prescribed_date } = req.body;
  const user = req.user;

  // Only customers can add prescriptions
  if (user.role !== 'customer') {
    return res.status(403).json({ success: false, message: 'Only customers can add prescriptions' });
  }

  if (!patient_name || !doctor_name || !prescription_details) {
    return res.status(400).json({ success: false, message: 'Missing required fields' });
  }

  const status = 'pending';

  db.run(
    `INSERT INTO prescriptions (customer_id, patient_name, doctor_name, prescription_details, prescribed_date, status) 
     VALUES (?, ?, ?, ?, ?, ?)`,
    [user.id, patient_name, doctor_name, prescription_details, prescribed_date || new Date().toISOString().split('T')[0], status],
    function(err) {
      if (err) {
        console.error('Add prescription error:', err);
        return res.status(500).json({ success: false, message: 'Failed to add prescription' });
      }

      db.get(
        `SELECT p.*, u.name as customer_name 
         FROM prescriptions p
         LEFT JOIN users u ON p.customer_id = u.id
         WHERE p.id = ?`,
        [this.lastID],
        (err, prescription) => {
          if (err) {
            return res.status(500).json({ success: false, message: 'Prescription added but failed to retrieve' });
          }

          res.status(201).json({
            success: true,
            message: 'Prescription submitted successfully',
            prescription
          });
        }
      );
    }
  );
});

// Verify prescription (pharmacist only)
app.put('/api/prescriptions/:id/verify', authMiddleware(), (req, res) => {
  const { id } = req.params;
  const pharmacist_id = req.user.id;
  const { status, notes } = req.body;

  // Only pharmacist can verify
  if (req.user.role !== 'pharmacist') {
    return res.status(403).json({ success: false, message: 'Only pharmacists can verify prescriptions' });
  }

  if (!status || !['verified', 'rejected'].includes(status)) {
    return res.status(400).json({ success: false, message: 'Invalid status. Must be "verified" or "rejected"' });
  }

  db.run(
    `UPDATE prescriptions 
     SET status = ?, verified_by = ?, verified_date = CURRENT_TIMESTAMP, notes = COALESCE(?, notes) 
     WHERE id = ? AND status = 'pending'`,
    [status, pharmacist_id, notes, id],
    function(err) {
      if (err) {
        console.error('Verify prescription error:', err);
        return res.status(500).json({ success: false, message: 'Verification failed' });
      }

      if (this.changes === 0) {
        return res.status(404).json({ success: false, message: 'Prescription not found or already processed' });
      }

      res.json({
        success: true,
        message: `Prescription ${status} successfully`
      });
    }
  );
});

// Get all orders
app.get('/api/orders', authMiddleware(), (req, res) => {
  const { status, customer_id } = req.query;
  const user = req.user;

  let sql = `
    SELECT o.*, u.name as customer_name, u2.name as cashier_name
    FROM orders o
    LEFT JOIN users u ON o.customer_id = u.id
    LEFT JOIN users u2 ON o.cashier_id = u2.id
    WHERE 1=1
  `;
  const params = [];

  // Apply filters based on user role
  if (user.role === 'customer') {
    sql += ' AND o.customer_id = ?';
    params.push(user.id);
  } else if (customer_id) {
    sql += ' AND o.customer_id = ?';
    params.push(customer_id);
  }

  if (status) {
    sql += ' AND o.status = ?';
    params.push(status);
  }

  sql += ' ORDER BY o.created_at DESC';

  db.all(sql, params, (err, orders) => {
    if (err) {
      console.error('Get orders error:', err);
      return res.status(500).json({ success: false, message: 'Database error' });
    }

    res.json({
      success: true,
      count: orders.length,
      orders
    });
  });
});

// Get pending orders (cashier/manager)
app.get('/api/orders/pending', authMiddleware(), (req, res) => {
  const user = req.user;

  if (!['cashier', 'manager'].includes(user.role)) {
    return res.status(403).json({ success: false, message: 'Insufficient permissions' });
  }

  db.all(
    `SELECT o.*, u.name as customer_name 
     FROM orders o
     LEFT JOIN users u ON o.customer_id = u.id
     WHERE o.status = 'pending'
     ORDER BY o.created_at ASC`,
    (err, orders) => {
      if (err) {
        console.error('Get pending orders error:', err);
        return res.status(500).json({ success: false, message: 'Database error' });
      }

      res.json({
        success: true,
        count: orders.length,
        orders
      });
    }
  );
});

// Get order by ID
app.get('/api/orders/:id', authMiddleware(), (req, res) => {
  const { id } = req.params;
  const user = req.user;

  db.get(
    `SELECT o.*, u.name as customer_name, u.email as customer_email, u2.name as cashier_name
     FROM orders o
     LEFT JOIN users u ON o.customer_id = u.id
     LEFT JOIN users u2 ON o.cashier_id = u2.id
     WHERE o.id = ?`,
    [id],
    (err, order) => {
      if (err) {
        console.error('Get order error:', err);
        return res.status(500).json({ success: false, message: 'Database error' });
      }

      if (!order) {
        return res.status(404).json({ success: false, message: 'Order not found' });
      }

      // Check permission for customers
      if (user.role === 'customer' && order.customer_id !== user.id) {
        return res.status(403).json({ success: false, message: 'Access denied' });
      }

      res.json({
        success: true,
        order
      });
    }
  );
});

// Create order (customer only)
app.post('/api/orders', authMiddleware(), (req, res) => {
  const user = req.user;
  const { items, payment_method, notes } = req.body;

  if (user.role !== 'customer') {
    return res.status(403).json({ success: false, message: 'Only customers can create orders' });
  }

  if (!items || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ success: false, message: 'No items in order' });
  }

  // Generate order number
  const order_number = `ORD-${Date.now()}`;
  
  // For demo, create a simple order
  const total_amount = 100.00;
  const tax_amount = total_amount * 0.10;
  const final_amount = total_amount + tax_amount;

  db.run(
    `INSERT INTO orders (order_number, customer_id, total_amount, tax_amount, final_amount, payment_method, notes) 
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [order_number, user.id, total_amount, tax_amount, final_amount, payment_method, notes],
    function(err) {
      if (err) {
        console.error('Create order error:', err);
        return res.status(500).json({ success: false, message: 'Failed to create order' });
      }

      res.status(201).json({
        success: true,
        message: 'Order created successfully',
        order: {
          id: this.lastID,
          order_number,
          total_amount,
          tax_amount,
          final_amount,
          status: 'pending'
        }
      });
    }
  );
});

// Process payment (cashier only)
app.post('/api/orders/:id/payment', authMiddleware(), (req, res) => {
  const { id } = req.params;
  const cashier_id = req.user.id;
  const { payment_method, payment_status, amount_paid } = req.body;

  if (req.user.role !== 'cashier') {
    return res.status(403).json({ success: false, message: 'Only cashiers can process payments' });
  }

  if (!payment_method || !payment_status) {
    return res.status(400).json({ success: false, message: 'Payment method and status required' });
  }

  db.run(
    `UPDATE orders 
     SET status = 'completed', payment_method = ?, payment_status = ?, cashier_id = ?, completed_date = CURRENT_TIMESTAMP 
     WHERE id = ? AND status = 'pending'`,
    [payment_method, payment_status, cashier_id, id],
    function(err) {
      if (err) {
        console.error('Process payment error:', err);
        return res.status(500).json({ success: false, message: 'Payment processing failed' });
      }

      if (this.changes === 0) {
        return res.status(404).json({ success: false, message: 'Order not found or already processed' });
      }

      // Create transaction record
      const transaction_number = `RC-${Date.now()}`;
      db.run(
        `INSERT INTO transactions (transaction_number, order_id, amount, payment_method, status) 
         VALUES (?, ?, (SELECT final_amount FROM orders WHERE id = ?), ?, ?)`,
        [transaction_number, id, id, payment_method, 'success'],
        (err) => {
          if (err) {
            console.error('Create transaction error:', err);
            // Still return success since order is updated
          }

          res.json({
            success: true,
            message: 'Payment processed successfully',
            receipt_number: transaction_number
          });
        }
      );
    }
  );
});

// Cart operations
app.get('/api/cart', authMiddleware(), (req, res) => {
  const user = req.user;

  db.all(
    `SELECT c.*, m.name, m.price, m.stock, m.category 
     FROM cart c
     LEFT JOIN medicines m ON c.medicine_id = m.id
     WHERE c.user_id = ?`,
    [user.id],
    (err, cartItems) => {
      if (err) {
        console.error('Get cart error:', err);
        return res.status(500).json({ success: false, message: 'Database error' });
      }

      res.json({
        success: true,
        cart: cartItems
      });
    }
  );
});

app.post('/api/cart', authMiddleware(), (req, res) => {
  const user = req.user;
  const { medicine_id, quantity = 1 } = req.body;

  if (!medicine_id) {
    return res.status(400).json({ success: false, message: 'Medicine ID required' });
  }

  // Check if medicine exists
  db.get('SELECT * FROM medicines WHERE id = ?', [medicine_id], (err, medicine) => {
    if (err || !medicine) {
      return res.status(404).json({ success: false, message: 'Medicine not found' });
    }

    // Check if already in cart
    db.get(
      'SELECT * FROM cart WHERE user_id = ? AND medicine_id = ?',
      [user.id, medicine_id],
      (err, existing) => {
        if (err) {
          console.error('Check cart error:', err);
          return res.status(500).json({ success: false, message: 'Database error' });
        }

        if (existing) {
          // Update quantity
          const newQuantity = existing.quantity + quantity;
          
          db.run(
            'UPDATE cart SET quantity = ? WHERE id = ?',
            [newQuantity, existing.id],
            function(err) {
              if (err) {
                console.error('Update cart error:', err);
                return res.status(500).json({ success: false, message: 'Failed to update cart' });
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
            [user.id, medicine_id, quantity],
            function(err) {
              if (err) {
                console.error('Add to cart error:', err);
                return res.status(500).json({ success: false, message: 'Failed to add to cart' });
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
});

app.delete('/api/cart/:medicine_id', authMiddleware(), (req, res) => {
  const user = req.user;
  const { medicine_id } = req.params;

  db.run(
    'DELETE FROM cart WHERE user_id = ? AND medicine_id = ?',
    [user.id, medicine_id],
    function(err) {
      if (err) {
        console.error('Remove from cart error:', err);
        return res.status(500).json({ success: false, message: 'Failed to remove from cart' });
      }

      if (this.changes === 0) {
        return res.status(404).json({ success: false, message: 'Item not found in cart' });
      }

      res.json({
        success: true,
        message: 'Removed from cart successfully'
      });
    }
  );
});

// Dashboard stats
app.get('/api/dashboard/stats', authMiddleware(), (req, res) => {
  const user = req.user;
  const today = new Date().toISOString().split('T')[0];
  const stats = {};

  switch (user.role) {
    case 'customer':
      // Get customer stats
      db.get('SELECT COUNT(*) as count FROM prescriptions WHERE customer_id = ?', [user.id], (err, result) => {
        stats.total_prescriptions = result?.count || 0;
        
        db.get('SELECT COUNT(*) as count FROM orders WHERE customer_id = ?', [user.id], (err, result) => {
          stats.total_orders = result?.count || 0;
          
          db.get('SELECT SUM(final_amount) as spent FROM orders WHERE customer_id = ? AND status = "completed"', [user.id], (err, result) => {
            stats.total_spent = result?.spent || 0;
            
            db.get('SELECT COUNT(*) as count FROM orders WHERE customer_id = ? AND status = "completed"', [user.id], (err, result) => {
              stats.completed_orders = result?.count || 0;
              
              res.json({
                success: true,
                stats
              });
            });
          });
        });
      });
      break;

    case 'pharmacist':
      // Get pharmacist stats
      db.get("SELECT COUNT(*) as count FROM prescriptions WHERE status = 'pending'", (err, result) => {
        stats.pending_prescriptions = result?.count || 0;
        
        db.get("SELECT COUNT(*) as count FROM medicines WHERE stock < min_stock AND stock > 0", (err, result) => {
          stats.low_stock_items = result?.count || 0;
          
          db.get(`SELECT COUNT(*) as count FROM prescriptions WHERE status = 'verified' AND verified_by = ? AND DATE(verified_date) = ?`, [user.id, today], (err, result) => {
            stats.verified_today = result?.count || 0;
            
            res.json({
              success: true,
              stats
            });
          });
        });
      });
      break;

    case 'cashier':
      // Get cashier stats
      db.get("SELECT COUNT(*) as count FROM orders WHERE status = 'pending'", (err, result) => {
        stats.pending_payments = result?.count || 0;
        
        db.get(`SELECT SUM(final_amount) as revenue FROM orders WHERE status = 'completed' AND cashier_id = ? AND DATE(completed_date) = ?`, [user.id, today], (err, result) => {
          stats.today_revenue = result?.revenue || 0;
          
          db.get(`SELECT COUNT(*) as count FROM orders WHERE status = 'completed' AND cashier_id = ? AND DATE(completed_date) = ?`, [user.id, today], (err, result) => {
            stats.today_transactions = result?.count || 0;
            
            res.json({
              success: true,
              stats
            });
          });
        });
      });
      break;

    case 'manager':
      // Get manager stats
      db.get(`SELECT SUM(final_amount) as total_revenue FROM orders WHERE status = 'completed' AND DATE(completed_date) = ?`, [today], (err, result) => {
        stats.today_revenue = result?.total_revenue || 0;
        
        db.get("SELECT COUNT(*) as count FROM orders WHERE status = 'pending'", (err, result) => {
          stats.pending_orders = result?.count || 0;
          
          db.get("SELECT COUNT(*) as count FROM medicines WHERE stock < min_stock AND stock > 0", (err, result) => {
            stats.low_stock_items = result?.count || 0;
            
            db.get(`SELECT COUNT(DISTINCT customer_id) as count FROM orders WHERE DATE(created_at) = ?`, [today], (err, result) => {
              stats.today_customers = result?.count || 0;
              
              res.json({
                success: true,
                stats
              });
            });
          });
        });
      });
      break;

    default:
      res.json({
        success: true,
        stats: {}
      });
  }
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found'
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Server error:', err.stack);
  res.status(500).json({
    success: false,
    message: 'Internal server error',
    error: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📡 API available at http://localhost:${PORT}/api`);
});