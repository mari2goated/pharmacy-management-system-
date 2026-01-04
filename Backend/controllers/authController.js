const bcrypt = require('bcryptjs');
const db = require('../config/database');
const { generateToken } = require('../config/auth');
const { validateEmail } = require('../utils/helper');
const logger = require('../utils/logger');

const register = async (req, res) => {
  try {
    const { username, email, password, name, role, phone, address } = req.body;

    // Validation
    if (!username || !email || !password || !name || !role) {
      return res.status(400).json({ 
        success: false, 
        message: 'Missing required fields' 
      });
    }

    if (!validateEmail(email)) {
      return res.status(400).json({ 
        success: false, 
        message: 'Invalid email format' 
      });
    }

    // Check if user exists
    db.get(
      'SELECT * FROM users WHERE email = ? OR username = ?',
      [email, username],
      async (err, user) => {
        if (err) {
          logger.error(`Database error: ${err.message}`);
          return res.status(500).json({ 
            success: false, 
            message: 'Database error' 
          });
        }

        if (user) {
          return res.status(400).json({ 
            success: false, 
            message: 'User already exists' 
          });
        }

        // Hash password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // Insert new user
        db.run(
          `INSERT INTO users (username, email, password, name, role, phone, address) 
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [username, email, hashedPassword, name, role, phone || null, address || null],
          function(err) {
            if (err) {
              logger.error(`Registration error: ${err.message}`);
              return res.status(500).json({ 
                success: false, 
                message: 'Registration failed' 
              });
            }

            const newUser = {
              id: this.lastID,
              username,
              email,
              name,
              role,
              phone,
              address
            };

            // Generate token
            const token = generateToken(this.lastID, role);

            logger.info(`User registered: ${email} (${role})`);
            res.status(201).json({
              success: true,
              message: 'Registration successful',
              user: newUser,
              token
            });
          }
        );
      }
    );
  } catch (error) {
    logger.error(`Registration error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ 
        success: false, 
        message: 'Email and password required' 
      });
    }

    db.get(
      'SELECT * FROM users WHERE email = ?',
      [email],
      async (err, user) => {
        if (err) {
          logger.error(`Login error: ${err.message}`);
          return res.status(500).json({ 
            success: false, 
            message: 'Database error' 
          });
        }

        if (!user) {
          return res.status(401).json({ 
            success: false, 
            message: 'Invalid credentials' 
          });
        }

        // Check password
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
          return res.status(401).json({ 
            success: false, 
            message: 'Invalid credentials' 
          });
        }

        // Generate token
        const token = generateToken(user.id, user.role);

        // Remove password from response
        const { password: _, ...userWithoutPassword } = user;

        logger.info(`User logged in: ${email} (${user.role})`);
        res.json({
          success: true,
          message: 'Login successful',
          user: userWithoutPassword,
          token
        });
      }
    );
  } catch (error) {
    logger.error(`Login error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

const getProfile = (req, res) => {
  try {
    const userId = req.user.userId;

    db.get(
      'SELECT id, username, email, role, name, phone, address, license_number, employee_id, shift_timing, company, created_at FROM users WHERE id = ?',
      [userId],
      (err, user) => {
        if (err) {
          logger.error(`Profile error: ${err.message}`);
          return res.status(500).json({ 
            success: false, 
            message: 'Database error' 
          });
        }

        if (!user) {
          return res.status(404).json({ 
            success: false, 
            message: 'User not found' 
          });
        }

        res.json({
          success: true,
          user
        });
      }
    );
  } catch (error) {
    logger.error(`Profile error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

const updateProfile = (req, res) => {
  try {
    const userId = req.user.userId;
    const { name, phone, address } = req.body;

    const updates = [];
    const params = [];

    if (name) {
      updates.push('name = ?');
      params.push(name);
    }

    if (phone) {
      updates.push('phone = ?');
      params.push(phone);
    }

    if (address) {
      updates.push('address = ?');
      params.push(address);
    }

    if (updates.length === 0) {
      return res.status(400).json({ 
        success: false, 
        message: 'No updates provided' 
      });
    }

    updates.push('updated_at = CURRENT_TIMESTAMP');
    params.push(userId);

    const sql = `UPDATE users SET ${updates.join(', ')} WHERE id = ?`;

    db.run(sql, params, function(err) {
      if (err) {
        logger.error(`Update profile error: ${err.message}`);
        return res.status(500).json({ 
          success: false, 
          message: 'Update failed' 
        });
      }

      if (this.changes === 0) {
        return res.status(404).json({ 
          success: false, 
          message: 'User not found' 
        });
      }

      logger.info(`Profile updated for user ID: ${userId}`);
      res.json({
        success: true,
        message: 'Profile updated successfully'
      });
    });
  } catch (error) {
    logger.error(`Update profile error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

module.exports = {
  register,
  login,
  getProfile,
  updateProfile
};