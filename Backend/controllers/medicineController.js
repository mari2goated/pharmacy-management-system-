const db = require('../config/database');
const logger = require('../utils/logger');

const getAllMedicines = (req, res) => {
  try {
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
        logger.error(`Get medicines error: ${err.message}`);
        return res.status(500).json({ 
          success: false, 
          message: 'Database error' 
        });
      }

      res.json({
        success: true,
        count: medicines.length,
        medicines
      });
    });
  } catch (error) {
    logger.error(`Get medicines error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

const getMedicineById = (req, res) => {
  try {
    const { id } = req.params;

    db.get('SELECT * FROM medicines WHERE id = ?', [id], (err, medicine) => {
      if (err) {
        logger.error(`Get medicine error: ${err.message}`);
        return res.status(500).json({ 
          success: false, 
          message: 'Database error' 
        });
      }

      if (!medicine) {
        return res.status(404).json({ 
          success: false, 
          message: 'Medicine not found' 
        });
      }

      res.json({
        success: true,
        medicine
      });
    });
  } catch (error) {
    logger.error(`Get medicine error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

const addMedicine = (req, res) => {
  try {
    const { name, description, category, price, stock, min_stock, manufacturer, expiry_date } = req.body;

    if (!name || !category || !price || stock === undefined) {
      return res.status(400).json({ 
        success: false, 
        message: 'Missing required fields' 
      });
    }

    const status = stock === 0 ? 'out-of-stock' : stock < (min_stock || 20) ? 'low-stock' : 'in-stock';

    db.run(
      `INSERT INTO medicines (name, description, category, price, stock, min_stock, manufacturer, expiry_date, status) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [name, description, category, price, stock, min_stock || 20, manufacturer, expiry_date, status],
      function(err) {
        if (err) {
          logger.error(`Add medicine error: ${err.message}`);
          return res.status(500).json({ 
            success: false, 
            message: 'Failed to add medicine' 
          });
        }

        db.get('SELECT * FROM medicines WHERE id = ?', [this.lastID], (err, medicine) => {
          if (err) {
            logger.error(`Get new medicine error: ${err.message}`);
            return res.status(500).json({ 
              success: false, 
              message: 'Medicine added but failed to retrieve' 
            });
          }

          logger.info(`Medicine added: ${name} (ID: ${this.lastID})`);
          res.status(201).json({
            success: true,
            message: 'Medicine added successfully',
            medicine
          });
        });
      }
    );
  } catch (error) {
    logger.error(`Add medicine error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

const updateMedicine = (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, category, price, stock, min_stock, manufacturer, expiry_date } = req.body;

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
      return res.status(400).json({ 
        success: false, 
        message: 'No updates provided' 
      });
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
        logger.error(`Update medicine error: ${err.message}`);
        return res.status(500).json({ 
          success: false, 
          message: 'Update failed' 
        });
      }

      if (this.changes === 0) {
        return res.status(404).json({ 
          success: false, 
          message: 'Medicine not found' 
        });
      }

      db.get('SELECT * FROM medicines WHERE id = ?', [id], (err, medicine) => {
        if (err) {
          logger.error(`Get updated medicine error: ${err.message}`);
          return res.status(500).json({ 
            success: false, 
            message: 'Updated but failed to retrieve' 
          });
        }

        logger.info(`Medicine updated: ID ${id}`);
        res.json({
          success: true,
          message: 'Medicine updated successfully',
          medicine
        });
      });
    });
  } catch (error) {
    logger.error(`Update medicine error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

const deleteMedicine = (req, res) => {
  try {
    const { id } = req.params;

    db.run('DELETE FROM medicines WHERE id = ?', [id], function(err) {
      if (err) {
        logger.error(`Delete medicine error: ${err.message}`);
        return res.status(500).json({ 
          success: false, 
          message: 'Delete failed' 
        });
      }

      if (this.changes === 0) {
        return res.status(404).json({ 
          success: false, 
          message: 'Medicine not found' 
        });
      }

      logger.info(`Medicine deleted: ID ${id}`);
      res.json({
        success: true,
        message: 'Medicine deleted successfully'
      });
    });
  } catch (error) {
    logger.error(`Delete medicine error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

const getLowStockMedicines = (req, res) => {
  try {
    db.all(
      'SELECT * FROM medicines WHERE stock < min_stock ORDER BY stock ASC',
      (err, medicines) => {
        if (err) {
          logger.error(`Get low stock error: ${err.message}`);
          return res.status(500).json({ 
            success: false, 
            message: 'Database error' 
          });
        }

        res.json({
          success: true,
          count: medicines.length,
          medicines
        });
      }
    );
  } catch (error) {
    logger.error(`Get low stock error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

const getMedicineCategories = (req, res) => {
  try {
    db.all(
      'SELECT DISTINCT category FROM medicines ORDER BY category',
      (err, categories) => {
        if (err) {
          logger.error(`Get categories error: ${err.message}`);
          return res.status(500).json({ 
            success: false, 
            message: 'Database error' 
          });
        }

        res.json({
          success: true,
          categories: categories.map(c => c.category)
        });
      }
    );
  } catch (error) {
    logger.error(`Get categories error: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
};

module.exports = {
  getAllMedicines,
  getMedicineById,
  addMedicine,
  updateMedicine,
  deleteMedicine,
  getLowStockMedicines,
  getMedicineCategories
};