const generateOrderNumber = () => {
  const timestamp = Date.now();
  const random = Math.floor(Math.random() * 1000);
  return `ORD-${timestamp}-${random}`;
};

const generateReceiptNumber = () => {
  const timestamp = Date.now();
  return `RC-${timestamp}`;
};

const generateTransactionNumber = () => {
  const timestamp = Date.now();
  return `TXN-${timestamp}`;
};

const generateRequestNumber = () => {
  const timestamp = Date.now();
  return `REQ-${timestamp}`;
};

const calculateTax = (amount, taxRate = 0.10) => {
  return amount * taxRate;
};

const validateEmail = (email) => {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(email);
};

const formatDate = (date) => {
  return new Date(date).toISOString().split('T')[0];
};

const formatDateTime = (date) => {
  return new Date(date).toISOString().replace('T', ' ').substring(0, 19);
};

module.exports = {
  generateOrderNumber,
  generateReceiptNumber,
  generateTransactionNumber,
  generateRequestNumber,
  calculateTax,
  validateEmail,
  formatDate,
  formatDateTime
};