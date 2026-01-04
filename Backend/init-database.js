const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const path = require('path');

// Create database connection
const db = new sqlite3.Database(path.join(__dirname, './database/pharmacy.db'), (err) => {
  if (err) {
    console.error('Error connecting to database:', err.message);
  } else {
    console.log('Connected to SQLite database');
    db.run('PRAGMA foreign_keys = ON');
  }
});

// Create database directory if it doesn't exist
const fs = require('fs');
const dbDir = path.join(__dirname, './database');
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const initDatabase = () => {
  // Users table
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('customer', 'pharmacist', 'cashier', 'manager', 'supplier')),
      name TEXT NOT NULL,
      phone TEXT,
      address TEXT,
      license_number TEXT,
      employee_id TEXT,
      shift_timing TEXT,
      company TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `, (err) => {
    if (err) console.error('Error creating users table:', err.message);
    else console.log('Users table created/verified');
  });

  // Medicines table
  db.run(`
    CREATE TABLE IF NOT EXISTS medicines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      category TEXT NOT NULL,
      price REAL NOT NULL DEFAULT 0.0,
      stock INTEGER NOT NULL DEFAULT 0,
      min_stock INTEGER NOT NULL DEFAULT 20,
      manufacturer TEXT,
      expiry_date DATE,
      status TEXT DEFAULT 'in-stock' CHECK(status IN ('in-stock', 'low-stock', 'out-of-stock')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `, (err) => {
    if (err) console.error('Error creating medicines table:', err.message);
    else console.log('Medicines table created/verified');
  });

  // Insert sample medicines
  setTimeout(() => {
    const medicines = [
      ['Amoxicillin 500mg', 'For bacterial infections', 'Antibiotic', 25.99, 150, 20, 'Generic Pharma', null],
      ['Paracetamol 500mg', 'For fever and pain', 'Pain Relief', 5.99, 200, 50, 'HealthPlus', null],
      ['Cetirizine 10mg', 'For allergy relief', 'Allergy', 8.50, 85, 30, 'AllerMed', null],
      ['Omeprazole 20mg', 'For acid reflux', 'Gastric', 15.80, 45, 20, 'GastroCare', null],
      ['Metformin 850mg', 'For diabetes management', 'Diabetes', 12.75, 12, 20, 'Diabeto', null],
      ['Atorvastatin 20mg', 'For cholesterol control', 'Cholesterol', 28.25, 0, 15, 'CardioPharm', null],
      ['Ventolin Inhaler', 'For asthma relief', 'Respiratory', 32.50, 25, 10, 'Respira', null],
      ['Ibuprofen 400mg', 'For pain and inflammation', 'Pain Relief', 8.99, 180, 40, 'PainFree', null]
    ];

    medicines.forEach((med, index) => {
      db.run(
        `INSERT OR IGNORE INTO medicines (name, description, category, price, stock, min_stock, manufacturer, expiry_date) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        med,
        (err) => {
          if (err) console.error(`Error inserting medicine ${med[0]}:`, err.message);
          else if (index === medicines.length - 1) console.log('Sample medicines inserted');
        }
      );
    });
  }, 1000);

  // Insert sample users
  setTimeout(() => {
    const salt = bcrypt.genSaltSync(10);
    
    const users = [
      ['customer', 'customer@example.com', bcrypt.hashSync('demo123', salt), 'customer', 'John Doe', '+12345678900', '123 Main St', null, null, null, null],
      ['pharmacist', 'pharmacist@example.com', bcrypt.hashSync('demo123', salt), 'pharmacist', 'Dr. Sarah Johnson', '+12345678901', null, 'PH-123456', null, '9AM-6PM', null],
      ['cashier', 'cashier@example.com', bcrypt.hashSync('demo123', salt), 'cashier', 'Michael Chen', '+12345678902', null, null, 'CSH-7890', '10AM-7PM', null],
      ['manager', 'manager@example.com', bcrypt.hashSync('demo123', salt), 'manager', 'David Miller', '+12345678903', null, null, 'MGR-001', null, null],
      ['supplier', 'supplier@example.com', bcrypt.hashSync('demo123', salt), 'supplier', 'James Anderson', '+12345678904', null, null, null, null, 'MediSupplies Inc']
    ];

    users.forEach((user, index) => {
      db.run(
        `INSERT OR IGNORE INTO users (username, email, password, role, name, phone, address, license_number, employee_id, shift_timing, company) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        user,
        (err) => {
          if (err) console.error(`Error inserting user ${user[0]}:`, err.message);
          else if (index === users.length - 1) console.log('Sample users inserted');
        }
      );
    });
  }, 2000);

  // Create other tables
  setTimeout(() => {
    // Prescriptions table
    db.run(`
      CREATE TABLE IF NOT EXISTS prescriptions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        customer_id INTEGER NOT NULL,
        patient_name TEXT NOT NULL,
        doctor_name TEXT NOT NULL,
        prescription_details TEXT NOT NULL,
        prescribed_date DATE NOT NULL,
        status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'verified', 'rejected', 'processed')),
        verified_by INTEGER,
        verified_date DATETIME,
        notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (customer_id) REFERENCES users(id),
        FOREIGN KEY (verified_by) REFERENCES users(id)
      )
    `, (err) => {
      if (err) console.error('Error creating prescriptions table:', err.message);
      else console.log('Prescriptions table created/verified');
    });

    // Orders table
    db.run(`
      CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_number TEXT UNIQUE NOT NULL,
        customer_id INTEGER NOT NULL,
        prescription_id INTEGER,
        total_amount REAL NOT NULL DEFAULT 0.0,
        tax_amount REAL NOT NULL DEFAULT 0.0,
        discount_amount REAL DEFAULT 0.0,
        final_amount REAL NOT NULL DEFAULT 0.0,
        status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'processing', 'completed', 'cancelled')),
        payment_method TEXT CHECK(payment_method IN ('cash', 'card', 'insurance', 'online')),
        payment_status TEXT DEFAULT 'pending' CHECK(payment_status IN ('pending', 'paid', 'failed')),
        cashier_id INTEGER,
        completed_date DATETIME,
        notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (customer_id) REFERENCES users(id),
        FOREIGN KEY (prescription_id) REFERENCES prescriptions(id),
        FOREIGN KEY (cashier_id) REFERENCES users(id)
      )
    `, (err) => {
      if (err) console.error('Error creating orders table:', err.message);
      else console.log('Orders table created/verified');
    });

    // Order items table
    db.run(`
      CREATE TABLE IF NOT EXISTS order_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL,
        medicine_id INTEGER NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 1,
        unit_price REAL NOT NULL,
        total_price REAL NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
        FOREIGN KEY (medicine_id) REFERENCES medicines(id)
      )
    `, (err) => {
      if (err) console.error('Error creating order_items table:', err.message);
      else console.log('Order items table created/verified');
    });

    // Cart table
    db.run(`
      CREATE TABLE IF NOT EXISTS cart (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        medicine_id INTEGER NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 1,
        added_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (medicine_id) REFERENCES medicines(id),
        UNIQUE(user_id, medicine_id)
      )
    `, (err) => {
      if (err) console.error('Error creating cart table:', err.message);
      else console.log('Cart table created/verified');
    });

    // Transactions table
    db.run(`
      CREATE TABLE IF NOT EXISTS transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        transaction_number TEXT UNIQUE NOT NULL,
        order_id INTEGER NOT NULL,
        amount REAL NOT NULL,
        payment_method TEXT NOT NULL,
        status TEXT DEFAULT 'success' CHECK(status IN ('success', 'failed', 'pending')),
        transaction_date DATETIME DEFAULT CURRENT_TIMESTAMP,
        notes TEXT,
        FOREIGN KEY (order_id) REFERENCES orders(id)
      )
    `, (err) => {
      if (err) console.error('Error creating transactions table:', err.message);
      else console.log('Transactions table created/verified');
    });

    // Suppliers table
    db.run(`
      CREATE TABLE IF NOT EXISTS suppliers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        company_name TEXT NOT NULL,
        contact_person TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        phone TEXT NOT NULL,
        address TEXT,
        status TEXT DEFAULT 'active' CHECK(status IN ('active', 'inactive')),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `, (err) => {
      if (err) console.error('Error creating suppliers table:', err.message);
      else console.log('Suppliers table created/verified');
    });

    // Stock requests table
    db.run(`
      CREATE TABLE IF NOT EXISTS stock_requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        request_number TEXT UNIQUE NOT NULL,
        medicine_id INTEGER NOT NULL,
        requested_by INTEGER NOT NULL,
        supplier_id INTEGER,
        quantity INTEGER NOT NULL,
        status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected', 'ordered', 'delivered')),
        requested_date DATETIME DEFAULT CURRENT_TIMESTAMP,
        approved_date DATETIME,
        expected_delivery DATE,
        notes TEXT,
        FOREIGN KEY (medicine_id) REFERENCES medicines(id),
        FOREIGN KEY (requested_by) REFERENCES users(id),
        FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
      )
    `, (err) => {
      if (err) console.error('Error creating stock_requests table:', err.message);
      else console.log('Stock requests table created/verified');
    });

    // Deliveries table
    db.run(`
      CREATE TABLE IF NOT EXISTS deliveries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        delivery_number TEXT UNIQUE NOT NULL,
        request_id INTEGER NOT NULL,
        supplier_id INTEGER NOT NULL,
        delivery_date DATE NOT NULL,
        received_date DATETIME,
        status TEXT DEFAULT 'scheduled' CHECK(status IN ('scheduled', 'in_transit', 'delivered', 'cancelled')),
        driver_name TEXT,
        vehicle_number TEXT,
        notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (request_id) REFERENCES stock_requests(id),
        FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
      )
    `, (err) => {
      if (err) console.error('Error creating deliveries table:', err.message);
      else console.log('Deliveries table created/verified');
    });

  }, 3000);
};

// Run initialization
initDatabase();

// Close database connection after 5 seconds
setTimeout(() => {
  db.close((err) => {
    if (err) {
      console.error('Error closing database:', err.message);
    } else {
      console.log('\n✅ Database initialization complete!');
      console.log('\nYou can now start the server with:');
      console.log('npm run dev');
    }
  });
}, 5000);