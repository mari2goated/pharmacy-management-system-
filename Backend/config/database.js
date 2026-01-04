const path = require('path');
const sqlite3 = require('sqlite3').verbose();

// Use existing global.db if server already created it, otherwise create a new one
if (!global.db) {
  const dbPath = path.join(__dirname, '../database/pharmacy.db');
  global.db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
      console.error('Failed to open database:', err.message);
    }
  });
}

module.exports = global.db;
