let bill = [];
let currentOrder = null;
let medicines = [];
// Default payment method to 'cash' to avoid null payment method when processing portal orders
let selectedPaymentMethod = 'cash';

document.addEventListener('DOMContentLoaded', () => {
  const token = localStorage.getItem('token');
  const role = localStorage.getItem('role');
  const user = JSON.parse(localStorage.getItem('user'));

  if (!token || role !== 'cashier') {
    alert('Please login as cashier');
    window.location.href = 'login.html';
    return;
  }

  initializeDashboard(user);
});

function initializeDashboard(user) {
  setupNav();
  loadDashboard();
  loadMedicines();
  setupEventListeners();
  updateProfile(user);
  updateDateTime();
  
  // Update time every minute
  setInterval(updateDateTime, 60000);
}

function setupNav() {
  document.getElementById('nav-dashboard').onclick = () => showSection('dashboard');
  document.getElementById('nav-payments').onclick = () => showSection('payments');
  document.getElementById('nav-transactions').onclick = () => showSection('transactions');
  document.getElementById('nav-profile').onclick = () => showSection('profile');
}

function showSection(section) {
  ['dashboard','payments','transactions','profile'].forEach(s => {
    document.getElementById(`${s}-section`).style.display = 'none';
    document.getElementById(`nav-${s}`)?.classList.remove('active');
  });

  document.getElementById(`${section}-section`).style.display = 'block';
  document.getElementById(`nav-${section}`)?.classList.add('active');

  if (section === 'dashboard') loadDashboard();
  if (section === 'transactions') loadTransactions();
  if (section === 'payments') {
    loadMedicines();
    renderBill();
    loadPortalOrders();
  }
}

// Load pending portal orders placed by customers
function loadPortalOrders() {
  try {
    const list = JSON.parse(localStorage.getItem('cashier-pending-orders') || '[]');
    const container = document.getElementById('portal-orders-list');
    if (!container) return;

    if (!list || list.length === 0) {
      container.innerHTML = '<div class="empty-state" style="padding:12px;">No portal orders</div>';
      return;
    }

    // Show newest first
    const sorted = list.slice().sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt));

    container.innerHTML = sorted.map(o => `
      <div class="portal-order-item" style="padding:10px; border-bottom:1px solid #eee; display:flex; justify-content:space-between; align-items:center;">
        <div>
          <div style="font-weight:600">${o.orderId}</div>
          <div style="font-size:0.9rem; color:#666">${o.customerName || o.customer} · $${(o.total||0).toFixed(2)}</div>
        </div>
        <div style="display:flex; gap:8px;">
          <button class="btn btn-sm btn-secondary" onclick="viewPortalOrder('${o.id}')">View</button>
          <button class="btn btn-sm btn-primary" onclick="loadPortalOrderIntoBill('${o.id}')">Load to Bill</button>
        </div>
      </div>
    `).join('');

  } catch (e) {
    console.error('loadPortalOrders failed', e);
  }
}

function viewPortalOrder(id) {
  const list = JSON.parse(localStorage.getItem('cashier-pending-orders') || '[]');
  const ord = list.find(o => String(o.id) === String(id));
  if (!ord) { alert('Order not found'); return; }

  const html = `Order: ${ord.orderId}\nCustomer: ${ord.customerName || ord.customer}\nTotal: $${(ord.total||0).toFixed(2)}\n\nItems:\n${(ord.items||[]).map(i=>`- ${i.name} x${i.quantity} @ $${i.price}`).join('\n')}`;
  alert(html);
}

// Load a portal order into the current bill for payment processing
function loadPortalOrderIntoBill(id) {
  const list = JSON.parse(localStorage.getItem('cashier-pending-orders') || '[]');
  const ord = list.find(o => String(o.id) === String(id));
  if (!ord) { alert('Order not found'); return; }

  // Replace current bill with order items
  bill = (ord.items || []).map(i => ({ id: i.id || null, name: i.name, price: i.price || 0, quantity: i.quantity || 1 }));
  // Keep reference to portal order so we can mark it completed after payment
  currentOrder = { portalOrderId: ord.id, portalOrderData: ord };
  // Use the portal order's preferred payment method if provided, otherwise default to 'cash'
  selectedPaymentMethod = ord.paymentMethod || 'cash';
  renderBill();
  showSection('payments');
  showMessage && showMessage(`Loaded portal order ${ord.orderId} into bill`, 'info');
}

// When payment processed, if it was for a portal order, mark it completed and notify customer
function finalizePortalOrderProcessing(portalId, receiptNo, paymentMethodRaw, paymentMethodLabel) {
  try {
    const list = JSON.parse(localStorage.getItem('cashier-pending-orders') || '[]');
    const idx = list.findIndex(o => String(o.id) === String(portalId));
    if (idx !== -1) {
      // Mark as completed and move out of pending into completed lists
      const entry = list[idx];
      entry.status = 'completed';
      entry.processedBy = JSON.parse(localStorage.getItem('user') || '{}').email || null;
      entry.processedAt = new Date().toISOString();
      entry.receiptNo = receiptNo || (`RC-${Date.now().toString().slice(-6)}`);
      entry.paymentMethod = paymentMethodRaw || entry.paymentMethod || 'cash';
      entry.paymentMethodLabel = paymentMethodLabel || getPaymentMethodName(entry.paymentMethod);

      // Remove from pending
      list.splice(idx, 1);
      localStorage.setItem('cashier-pending-orders', JSON.stringify(list));

      // Add to completed list for cashier history
      try {
        const completed = JSON.parse(localStorage.getItem('cashier-completed-orders') || '[]');
        completed.push(entry);
        localStorage.setItem('cashier-completed-orders', JSON.stringify(completed));
      } catch (e) { console.warn('Could not update cashier-completed-orders', e); }

      // Also map to manager 'orders' structure for compatibility
      try {
        const legacy = JSON.parse(localStorage.getItem('orders') || '[]');
        const managerOrder = {
          id: Date.now(),
          prescriptionId: entry.prescriptionId || null,
          customer: entry.customer || entry.customerName || null,
          amount: Number(entry.total || 0),
          date: entry.createdAt || new Date().toISOString(),
          created_at: entry.createdAt || new Date().toISOString(),
          paymentMethod: entry.paymentMethodLabel || entry.paymentMethod || 'Cash',
          status: 'Completed',
          medicines: Array.isArray(entry.items) ? entry.items.map(i => i.name) : [],
          receiptNo: entry.receiptNo || (`RC-${Date.now().toString().slice(-6)}`),
          processedBy: entry.processedBy || null,
          customerEmail: entry.customer || null
        };
        legacy.push(managerOrder);
        localStorage.setItem('orders', JSON.stringify(legacy));
      } catch (e) { console.warn('Could not write to orders', e); }

      // Notify customer by writing a small key that customer.js listens for
      try {
        const payload = {
          orderId: entry.orderId || entry.orderId,
          customer: entry.customer || null,
          receiptNo: entry.receiptNo,
          paymentMethod: entry.paymentMethod,
          paymentMethodLabel: entry.paymentMethodLabel
        };
        localStorage.setItem('last_confirmed_order', JSON.stringify(payload));
      } catch (e) { console.warn('Could not set last_confirmed_order', e); }

      // Refresh portal orders UI
      try { loadPortalOrders(); } catch (e) { /* ignore */ }
    }
  } catch (e) { console.error('finalizePortalOrderProcessing failed', e); }
}

// Listen for updates from other tabs when new portal orders arrive
window.addEventListener('storage', (e) => {
  if (!e) return;
  if (e.key === 'cashier-pending-orders' || e.key === 'cashier_pending_ts') {
    try { loadPortalOrders(); } catch (err) {}
  }
});

function updateDateTime() {
  const now = new Date();
  const timeString = now.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
  const dateString = now.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
  
  document.getElementById('footer-time').textContent = timeString;
  document.getElementById('current-date').textContent = dateString;
}

function setupEventListeners() {
  // Bill actions
  document.getElementById('confirm-payment-btn').onclick = confirmPayment;
  
  // Search functionality
  document.getElementById('medicine-search').addEventListener('input', searchMedicines);
}

function updateProfile(user) {
  document.getElementById('cashier-name').textContent = user?.name || 'Cashier';
  document.getElementById('profile-name').textContent = user?.name || 'Cashier';
  document.getElementById('profile-email').textContent = user?.email || 'cashier@pharmacare.com';
  document.getElementById('profile-id').textContent = user?.id || 'CA001';
  
  // Set random profile data for demo
  document.getElementById('profile-phone').textContent = user?.phone || '+92 300 ' + Math.floor(Math.random() * 9000000 + 1000000);
  document.getElementById('profile-join-date').textContent = user?.joinDate || 'January 2023';
  document.getElementById('profile-branch').textContent = user?.branch || 'Main Branch';
}

// DASHBOARD
async function loadDashboard() {
  try {
    updateDateTime();
    
    // For demo, we'll use simulated data
    simulateDashboardData();
    
    // In real app, uncomment this:
    // const result = await api.getOrders();
    // if (!result.success) return;
    // processDashboardData(result.orders);
    
  } catch (error) {
    console.error('Error loading dashboard:', error);
  }
}

function simulateDashboardData() {
  // Simulate random data for demo
  const todayTransactions = Math.floor(Math.random() * 20) + 5;
  const pendingPayments = Math.floor(Math.random() * 5);
  const todayRevenue = (Math.random() * 5000 + 1000).toFixed(2);
  
  document.getElementById('todayTransactions').textContent = todayTransactions;
  document.getElementById('pendingPayments').textContent = pendingPayments;
  document.getElementById('todayRevenue').textContent = todayRevenue;
  
  // Update profile stats
  document.getElementById('profile-total-tx').textContent = (todayTransactions * 30).toLocaleString();
  document.getElementById('profile-success-rate').textContent = '99.8%';
}

function processDashboardData(orders) {
  const today = new Date().toDateString();
  const todayOrders = orders.filter(o =>
    new Date(o.created_at).toDateString() === today
  );

  document.getElementById('todayTransactions').textContent = todayOrders.length;
  document.getElementById('pendingPayments').textContent =
    todayOrders.filter(o => o.status !== 'completed').length;

  const revenue = todayOrders.reduce((s,o)=>s+(o.final_amount||0),0);
  document.getElementById('todayRevenue').textContent = revenue.toFixed(2);
}

// MEDICINES
async function loadMedicines() {
  try {
    // Prefer the live medicines in localStorage, otherwise fall back to demo samples
    const stored = JSON.parse(localStorage.getItem('medicines') || '[]');
    let meds = [];

    if (stored && stored.length) {
      meds = stored;
    } else {
      // For demo, create sample medicines
      const sampleMedicines = [
        { id: 1, name: 'Paracetamol', price: 2.50, stock: 200 },
        { id: 2, name: 'Ibuprofen', price: 8.99, stock: 180 },
        { id: 3, name: 'Amoxicillin', price: 15.80, stock: 45 },
        { id: 4, name: 'Ventolin', price: 32.50, stock: 80 },
        { id: 5, name: 'Atorvastatin', price: 10.00, stock: 120 },
        { id: 6, name: 'Metformin', price: 5.99, stock: 150 },
        { id: 7, name: 'Losartan', price: 12.75, stock: 90 },
        { id: 8, name: 'Levothyroxine', price: 7.50, stock: 110 },
        { id: 9, name: 'Azithromycin', price: 18.25, stock: 65 },
        { id: 10, name: 'Cetirizine', price: 4.99, stock: 200 }
      ];
      meds = sampleMedicines;
    }

    medicines = meds;
    renderMedicineList(medicines);

  } catch (error) {
    console.error('Error loading medicines:', error);
  }
}

function renderMedicineList(medicinesList) {
  const container = document.getElementById('medicine-list');
  
  if (!medicinesList || medicinesList.length === 0) {
    container.innerHTML = '<div class="empty-bill"><p>No medicines available</p></div>';
    return;
  }
  
  container.innerHTML = medicinesList.map(medicine => `
    <div class="medicine-item" data-id="${medicine.id}">
      <div class="medicine-info">
        <div class="medicine-name">${medicine.name}</div>
        <div class="medicine-stock">${medicine.stock === 0 ? '<span class="badge badge-danger">Out of Stock</span>' : medicine.stock + ' in stock'}</div>
      </div>
      <div class="medicine-price">$${medicine.price.toFixed(2)}</div>
      <button class="add-to-bill-btn" onclick="addToBill(${medicine.id})" ${medicine.stock === 0 ? 'disabled' : ''}>
        <i class="fas fa-plus"></i> ${medicine.stock === 0 ? 'Out of Stock' : 'Add to Bill'}
      </button>
    </div>
  `).join('');
}

function searchMedicines() {
  const searchTerm = document.getElementById('medicine-search').value.toLowerCase();
  
  if (!searchTerm) {
    renderMedicineList(medicines);
    return;
  }
  
  const filtered = medicines.filter(medicine =>
    medicine.name.toLowerCase().includes(searchTerm) ||
    medicine.price.toString().includes(searchTerm)
  );
  
  renderMedicineList(filtered);
}

// BILL MANAGEMENT
function addToBill(medicineId) {
  const medicine = medicines.find(m => m.id === medicineId);
  if (!medicine) return;
  
  const existingItem = bill.find(item => item.id === medicineId);
  
  if (existingItem) {
    if (existingItem.quantity >= medicine.stock) {
      alert(`Only ${medicine.stock} units available in stock`);
      return;
    }
    existingItem.quantity++;
  } else {
    bill.push({
      id: medicine.id,
      name: medicine.name,
      price: medicine.price,
      quantity: 1
    });
  }
  
  renderBill();
}

function removeFromBill(medicineId) {
  const index = bill.findIndex(item => item.id === medicineId);
  if (index !== -1) {
    bill.splice(index, 1);
    renderBill();
  }
}

function updateQuantity(medicineId, change) {
  const item = bill.find(item => item.id === medicineId);
  if (!item) return;
  
  const medicine = medicines.find(m => m.id === medicineId);
  
  const newQuantity = item.quantity + change;
  if (newQuantity < 1) {
    removeFromBill(medicineId);
    return;
  }
  
  if (medicine && newQuantity > medicine.stock) {
    alert(`Only ${medicine.stock} units available in stock`);
    return;
  }
  
  item.quantity = newQuantity;
  renderBill();
}

function clearBill() {
  if (bill.length === 0) return;
  
  if (confirm('Are you sure you want to clear the bill?')) {
    bill = [];
    renderBill();
  }
}

function renderBill() {
  const billItemsContainer = document.getElementById('bill-items');
  let subtotal = 0;
  
  if (bill.length === 0) {
    billItemsContainer.innerHTML = `
      <div class="empty-bill">
        <i class="fas fa-shopping-basket"></i>
        <p>No items added to bill</p>
        <p class="subtext">Add medicines from the left panel</p>
      </div>
    `;
    
    document.getElementById('bill-subtotal').textContent = '0.00';
    document.getElementById('bill-tax').textContent = '0.00';
    document.getElementById('bill-total').textContent = '0.00';
    document.getElementById('payment-total').textContent = '0.00';
    
    document.getElementById('confirm-payment-btn').disabled = true;
    return;
  }
  
  // Render bill items
  billItemsContainer.innerHTML = bill.map(item => {
    const itemTotal = item.quantity * item.price;
    subtotal += itemTotal;
    
    return `
      <div class="bill-item">
        <div class="item-info">
          <span class="item-name">${item.name}</span>
          <div class="item-qty-controls">
            <button class="qty-btn" onclick="updateQuantity(${item.id}, -1)">
              <i class="fas fa-minus"></i>
            </button>
            <span class="item-qty">${item.quantity}</span>
            <button class="qty-btn" onclick="updateQuantity(${item.id}, 1)">
              <i class="fas fa-plus"></i>
            </button>
          </div>
        </div>
        <div class="item-right">
          <span class="item-price">$${itemTotal.toFixed(2)}</span>
          <button class="remove-item-btn" onclick="removeFromBill(${item.id})" title="Remove item">
            <i class="fas fa-times"></i>
          </button>
        </div>
      </div>
    `;
  }).join('');
  
  // Calculate totals
  const tax = subtotal * 0.05; // 5% tax
  const total = subtotal + tax;
  
  document.getElementById('bill-subtotal').textContent = subtotal.toFixed(2);
  document.getElementById('bill-tax').textContent = tax.toFixed(2);
  document.getElementById('bill-total').textContent = total.toFixed(2);
  document.getElementById('payment-total').textContent = total.toFixed(2);
  
  document.getElementById('confirm-payment-btn').disabled = false;
}

// PAYMENT PROCESSING
async function confirmPayment() {
  if (bill.length === 0) {
    alert('Please add items to the bill before confirming payment');
    return;
  }
  
  showPaymentMethodModal();
}

function showPaymentMethodModal() {
  const modalHTML = `
    <div class="modal-overlay" id="payment-method-modal">
      <div class="payment-modal">
        <div class="modal-header">
          <h3><i class="fas fa-credit-card"></i> Select Payment Method</h3>
        </div>
        <div class="modal-body">
          <div class="payment-options">
            <div class="payment-option" data-method="cash" onclick="selectPaymentMethod('cash', this)">
              <div class="payment-icon cash">
                <i class="fas fa-money-bill-wave"></i>
              </div>
              <div class="payment-text">
                <h4>Cash</h4>
                <p>Pay with cash</p>
              </div>
            </div>
            
            <div class="payment-option" data-method="card" onclick="selectPaymentMethod('card', this)">
              <div class="payment-icon card">
                <i class="fas fa-credit-card"></i>
              </div>
              <div class="payment-text">
                <h4>Credit/Debit Card</h4>
                <p>Pay with card</p>
              </div>
            </div>
            
            <div class="payment-option" data-method="wallet" onclick="selectPaymentMethod('wallet', this)">
              <div class="payment-icon wallet">
                <i class="fas fa-wallet"></i>
              </div>
              <div class="payment-text">
                <h4>Digital Wallet</h4>
                <p>Pay with mobile wallet</p>
              </div>
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn-secondary" onclick="closePaymentModal()">Cancel</button>
        </div>
      </div>
    </div>
  `;
  
  document.body.insertAdjacentHTML('beforeend', modalHTML);
  // Pre-select current payment method in the modal UI
  try { selectPaymentMethod(selectedPaymentMethod || 'cash'); } catch (e) { /* ignore */ }
}

function selectPaymentMethod(method, el) {
  // set selectedPaymentMethod (fallback to 'cash')
  selectedPaymentMethod = method || selectedPaymentMethod || 'cash';

  // Highlight selected option
  document.querySelectorAll('.payment-option').forEach(option => option.classList.remove('selected'));

  if (el && el.classList) {
    el.classList.add('selected');
  } else {
    const match = document.querySelector(`.payment-option[data-method="${selectedPaymentMethod}"]`);
    if (match) match.classList.add('selected');
  }

  // Update confirm button to show chosen method
  const modalFooter = document.querySelector('.modal-footer');
  if (modalFooter) {
    modalFooter.innerHTML = `
      <button class="btn-secondary" onclick="closePaymentModal()">Cancel</button>
      <button class="btn-primary" onclick="processPayment()">Confirm Payment (${getPaymentMethodName(selectedPaymentMethod)})</button>
    `;
  }
}

function closePaymentModal() {
  const modal = document.getElementById('payment-method-modal');
  if (modal) {
    modal.remove();
  }
  selectedPaymentMethod = null;
}

async function processPayment() {
  // Ensure there's always a selected payment method (default to 'cash')
  if (!selectedPaymentMethod) {
    selectedPaymentMethod = 'cash';
  }
  
  closePaymentModal();
  showProcessingModal();
  
  try {
    // Prepare order data
    const orderData = {
      items: bill.map(item => ({
        medicine_id: item.id,
        quantity: item.quantity,
        price: item.price
      })),
      payment_method: selectedPaymentMethod,
      status: 'completed',
      subtotal: parseFloat(document.getElementById('bill-subtotal').textContent),
      tax: parseFloat(document.getElementById('bill-tax').textContent),
      total: parseFloat(document.getElementById('bill-total').textContent)
    };
    
    // Simulate API call delay
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // For demo, simulate successful payment
    const result = { success: true, order: { 
      id: Date.now(),
      order_number: 'ORD' + Math.random().toString(36).substr(2, 9).toUpperCase()
    }};
    
    // In real app, uncomment this:
    // const result = await api.createOrder(orderData);
    
    if (result.success) {
      hideProcessingModal();
      
      // Capture any portalOrderId if this bill was loaded from a portal order
      const portalOrderId = currentOrder && currentOrder.portalOrderId ? currentOrder.portalOrderId : null;

      // Create receipt
      const paymentMethodRaw = selectedPaymentMethod || 'cash';
      const paymentMethodLabel = getPaymentMethodName(paymentMethodRaw);

      currentOrder = {
        order_number: result.order.order_number || 'ORD' + Date.now().toString().slice(-6),
        items: [...bill],
        payment_method: paymentMethodRaw,
        payment_method_label: paymentMethodLabel,
        subtotal: orderData.subtotal,
        tax: orderData.tax,
        total: orderData.total,
        date: new Date().toLocaleString(),
        cashier: JSON.parse(localStorage.getItem('user')).name || 'Cashier',
        time: new Date().toLocaleTimeString()
      };
      
      // Show receipt
      showReceiptModal(currentOrder);
      
      // Reset bill
      bill = [];
      renderBill();
      
      // Update dashboard
      loadDashboard();

      // If this originated from a portal order, finalize that portal order entry
      try {
        if (portalOrderId) {
          finalizePortalOrderProcessing(portalOrderId, currentOrder.order_number, paymentMethodRaw, paymentMethodLabel);
        }
      } catch (e) { console.warn('Could not finalize portal order', e); }
      
    } else {
      hideProcessingModal();
      alert('Payment Failed: ' + (result.message || 'Unknown error'));
    }
    
  } catch (error) {
    hideProcessingModal();
    console.error('Payment error:', error);
    alert('Payment Failed: Network error');
  }
}

function getPaymentMethodName(method) {
  const methods = {
    'cash': 'Cash',
    'card': 'Credit/Debit Card',
    'wallet': 'Digital Wallet'
  };
  return methods[method] || method;
}

function showProcessingModal() {
  const modalHTML = `
    <div class="modal-overlay" id="processing-modal">
      <div class="processing-modal">
        <div class="processing-icon">
          <i class="fas fa-spinner"></i>
        </div>
        <div class="processing-text">
          <h4>Processing Payment...</h4>
          <p>Please wait while we process your payment</p>
        </div>
      </div>
    </div>
  `;
  
  document.body.insertAdjacentHTML('beforeend', modalHTML);
}

function hideProcessingModal() {
  const modal = document.getElementById('processing-modal');
  if (modal) {
    modal.remove();
  }
}

// RECEIPT GENERATION
function showReceiptModal(order) {
  const modalHTML = `
    <div class="modal-overlay" id="receipt-modal-overlay">
      <div class="receipt-modal">
        <div class="receipt-header">
          <h3><i class="fas fa-receipt"></i> Payment Successful!</h3>
          <p>Order #: ${order.order_number}</p>
          <p>${order.date}</p>
        </div>
        <div class="receipt-body">
          <div class="receipt-info">
            <div>
              <p style="margin: 0; font-weight: 600;">Cashier</p>
              <p style="margin: 5px 0 0 0;">${order.cashier}</p>
            </div>
            <div style="text-align: right;">
              <p style="margin: 0; font-weight: 600;">Time</p>
              <p style="margin: 5px 0 0 0;">${order.time}</p>
            </div>
          </div>
          
          <div class="receipt-items">
            ${order.items.map(item => `
              <div class="receipt-item">
                <span>${item.name} × ${item.quantity}</span>
                <span>$${(item.price * item.quantity).toFixed(2)}</span>
              </div>
            `).join('')}
          </div>
          
          <div class="receipt-item">
            <span>Subtotal</span>
            <span>$${order.subtotal.toFixed(2)}</span>
          </div>
          <div class="receipt-item">
            <span>Tax (5%)</span>
            <span>$${order.tax.toFixed(2)}</span>
          </div>
          <div class="receipt-total">
            <span>Total</span>
            <span>$${order.total.toFixed(2)}</span>
          </div>
          
          <div style="margin-top: 20px; padding: 15px; background: #f8f9fa; border-radius: 5px;">
            <p style="margin: 0; font-weight: 600; color: #2c3e50;">Payment Method</p>
            <p style="margin: 5px 0 0 0; color: #27ae60;">${order.payment_method}</p>
          </div>
        </div>
        <div class="receipt-footer">
          <p>Thank you for your purchase!</p>
          <p>PharmaCare - Your Health, Our Priority</p>
        </div>
        <div class="modal-footer">
          <button class="btn-secondary" onclick="closeReceiptModal()">Close</button>
          <button class="btn-primary" onclick="printReceipt()">
            <i class="fas fa-print"></i> Print Receipt
          </button>
        </div>
      </div>
    </div>
  `;
  
  document.body.insertAdjacentHTML('beforeend', modalHTML);
}

function closeReceiptModal() {
  const modal = document.getElementById('receipt-modal-overlay');
  if (modal) {
    modal.remove();
  }
  currentOrder = null;
}

function printReceipt() {
  if (!currentOrder) return;
  
  const printWindow = window.open('', '_blank');
  const printContent = generatePrintableReceipt(currentOrder);
  
  printWindow.document.write(printContent);
  printWindow.document.close();
  printWindow.focus();
  printWindow.print();
  printWindow.close();
}

function generatePrintableReceipt(order) {
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <title>Receipt - ${order.order_number}</title>
      <style>
        body {
          font-family: 'Courier New', monospace;
          margin: 0;
          padding: 20px;
          max-width: 300px;
          margin: 0 auto;
        }
        .header {
          text-align: center;
          margin-bottom: 20px;
          border-bottom: 2px dashed #000;
          padding-bottom: 15px;
        }
        .header h2 {
          margin: 0 0 10px 0;
          color: #2c3e50;
        }
        .item-row {
          display: flex;
          justify-content: space-between;
          margin: 5px 0;
          font-size: 14px;
        }
        .total-row {
          font-weight: bold;
          border-top: 2px dashed #000;
          padding-top: 10px;
          margin-top: 10px;
          font-size: 16px;
        }
        .footer {
          text-align: center;
          margin-top: 20px;
          font-size: 12px;
          color: #666;
        }
        .divider {
          border-top: 1px dashed #000;
          margin: 15px 0;
        }
      </style>
    </head>
    <body>
      <div class="header">
        <h2>PharmaCare</h2>
        <p>Order #: ${order.order_number}</p>
        <p>Date: ${order.date}</p>
        <p>Cashier: ${order.cashier}</p>
      </div>
      
      ${order.items.map(item => `
        <div class="item-row">
          <span>${item.name} × ${item.quantity}</span>
          <span>$${(item.price * item.quantity).toFixed(2)}</span>
        </div>
      `).join('')}
      
      <div class="divider"></div>
      
      <div class="item-row">
        <span>Subtotal</span>
        <span>$${order.subtotal.toFixed(2)}</span>
      </div>
      <div class="item-row">
        <span>Tax (5%)</span>
        <span>$${order.tax.toFixed(2)}</span>
      </div>
      <div class="item-row total-row">
        <span>TOTAL</span>
        <span>$${order.total.toFixed(2)}</span>
      </div>
      
      <div class="divider"></div>
      
      <div class="item-row">
        <span>Payment Method:</span>
        <span>${order.payment_method}</span>
      </div>
      
      <div class="footer">
        <p>Thank you for your purchase!</p>
        <p>PharmaCare - Your Health, Our Priority</p>
        <p>Contact: (042) 111-123-456</p>
      </div>
    </body>
    </html>
  `;
}

// TRANSACTIONS
async function loadTransactions() {
  try {
    showSection('transactions');
    
    // For demo, generate sample transactions
    const sampleTransactions = generateSampleTransactions();
    renderTransactions(sampleTransactions);
    
    // In real app, uncomment this:
    // const result = await api.getOrders();
    // if (!result.success) return;
    // processTransactionsData(result.orders);
    
  } catch (error) {
    console.error('Error loading transactions:', error);
  }
}

function refreshTransactions() {
  document.getElementById('transactions-list').innerHTML = '<div class="loading">Refreshing...</div>';
  setTimeout(loadTransactions, 1000);
}

function generateSampleTransactions() {
  const transactions = [];
  const methods = ['cash', 'card', 'wallet'];
  const now = new Date();
  
  for (let i = 0; i < 15; i++) {
    const amount = (Math.random() * 200 + 10).toFixed(2);
    const method = methods[Math.floor(Math.random() * methods.length)];
    const time = new Date(now - Math.random() * 86400000); // Random time today
    
    transactions.push({
      id: 'ORD' + (1000 + i),
      amount: parseFloat(amount),
      method: method,
      time: time.toLocaleTimeString(),
      status: 'completed'
    });
  }
  
  return transactions.sort((a, b) => new Date(b.time) - new Date(a.time));
}

function renderTransactions(transactions) {
  const container = document.getElementById('transactions-list');
  
  if (!transactions || transactions.length === 0) {
    container.innerHTML = '<div class="empty-bill"><p>No transactions today</p></div>';
    return;
  }
  
  container.innerHTML = transactions.map(tx => `
    <div class="transaction-row">
      <div class="transaction-info">
        <div class="transaction-id">${tx.id}</div>
        <div class="transaction-time">${tx.time}</div>
      </div>
      <div class="transaction-amount">$${tx.amount.toFixed(2)}</div>
      <div class="transaction-method">${getPaymentMethodName(tx.method)}</div>
    </div>
  `).join('');
  
  // Update summary
  const totalAmount = transactions.reduce((sum, tx) => sum + tx.amount, 0);
  document.getElementById('total-transactions').textContent = transactions.length;
  document.getElementById('transactions-total').textContent = totalAmount.toFixed(2);
}

function processTransactionsData(orders) {
  const today = new Date().toDateString();
  const todayOrders = orders.filter(o =>
    new Date(o.created_at).toDateString() === today
  ).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  
  renderTransactions(todayOrders.map(order => ({
    id: order.order_number || order.id,
    amount: order.final_amount || 0,
    method: order.payment_method || 'cash',
    time: new Date(order.created_at).toLocaleTimeString(),
    status: order.status || 'completed'
  })));
}

// UTILITY FUNCTIONS
function printTodayReport() {
  alert('Printing today\'s report...');
  // Implement print functionality
}

// LOGOUT
function logout() {
  if (confirm('Are you sure you want to logout?')) {
    localStorage.clear();
    window.location.href = 'index.html';
  }
}