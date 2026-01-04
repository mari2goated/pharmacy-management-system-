const fs = require('fs');
const path = require('path');

const logDir = path.join(__dirname, '../logs');
if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir);
}

const logStream = fs.createWriteStream(
  path.join(logDir, `app-${new Date().toISOString().split('T')[0]}.log`),
  { flags: 'a' }
);

const logger = {
  info: (message) => {
    const logMessage = `[INFO] ${new Date().toISOString()} - ${message}\n`;
    console.log(logMessage.trim());
    logStream.write(logMessage);
  },
  error: (message) => {
    const logMessage = `[ERROR] ${new Date().toISOString()} - ${message}\n`;
    console.error(logMessage.trim());
    logStream.write(logMessage);
  },
  warn: (message) => {
    const logMessage = `[WARN] ${new Date().toISOString()} - ${message}\n`;
    console.warn(logMessage.trim());
    logStream.write(logMessage);
  }
};

module.exports = logger;