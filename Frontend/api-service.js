// api-service.js - Frontend API Service

const API_BASE_URL = 'http://localhost:3000/api';

class APIService {
  constructor() {
    this.token = localStorage.getItem('token');
    this.user = JSON.parse(localStorage.getItem('user') || '{}');
    this.offline = false;
    this._mockCartKey = 'mock_cart';
    this._mockMedsKey = 'mock_medicines';
    this._mockUsersKey = 'mock_users';
    this._mockOrdersKey = 'mock_orders';
    this._mockManagerOrdersKey = 'manager_orders';
    this._mockPharmacistPrescriptionsKey = 'pharmacist_prescriptions';
  }

  async request(endpoint, method = 'GET', data = null) {
    const url = `${API_BASE_URL}${endpoint}`;
    
    const headers = {
      'Content-Type': 'application/json',
    };
    
    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }
    
    const config = {
      method,
      headers,
      mode: 'cors',
      credentials: 'include'
    };
    
    if (data && (method === 'POST' || method === 'PUT' || method === 'DELETE')) {
      config.body = JSON.stringify(data);
    }
    
    try {
      const response = await fetch(url, config);
      
      const contentType = response.headers.get('content-type');
      if (!contentType || !contentType.includes('application/json')) {
        const text = await response.text();
        throw new Error(`Server returned non-JSON: ${response.status} - ${text.substring(0, 100)}`);
      }
      
      const result = await response.json();
      
      if (!response.ok) {
        throw new Error(result.message || `API request failed: ${response.status}`);
      }
      
      return result;
    } catch (error) {
      console.error('API Error at', endpoint, ':', error);
      
      if (error.message.includes('Failed to fetch')) {
        console.error('⚠️ Backend server may not be running!');
        console.error('💡 Run this in your backend folder: npm run dev');
      }
      
      throw error;
    }
  }

  // Auth methods
  async login(email, password) {
    try {
      const result = await this.request('/auth/login', 'POST', { email, password });
      if (result.success) {
        this.token = result.token || result.user.email;
        this.user = result.user;
        localStorage.setItem('token', this.token);
        localStorage.setItem('user', JSON.stringify(this.user));
        localStorage.setItem('role', this.user.role);
      }
      return result;
    } catch (error) {
      if (error.message && error.message.includes('Failed to fetch')) {
        this.offline = true;
        const mock = this._mockLoginUser(email, password);
        if (mock.success) {
          this.token = 'offline-customer-token';
          this.user = mock.user;
          localStorage.setItem('token', this.token);
          localStorage.setItem('user', JSON.stringify(this.user));
          localStorage.setItem('role', this.user.role);
        }
        return mock;
      }
      throw error;
    }
  }

  async register(name, email, password) {
    try {
      const username = email.split('@')[0];
      const result = await this.request('/auth/register', 'POST', { username, name, email, password, role: 'customer' });
      return result;
    } catch (error) {
      if (error.message && error.message.includes('Failed to fetch')) {
        this.offline = true;
        return this._mockRegisterUser(name, email, password);
      }
      throw error;
    }
  }

  logout() {
    this.token = null;
    this.user = {};
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('role');
  }

  isAuthenticated() {
    return !!this.token;
  }

  getCurrentUser() {
    return this.user;
  }

  getCurrentRole() {
    return this.user?.role;
  }

  // Medicine methods
  async getMedicines(params = {}) {
    const query = new URLSearchParams(params).toString();
    try {
      const res = await this.request(`/medicines${query ? `?${query}` : ''}`);
      return res;
    } catch (error) {
      if (error.message && error.message.includes('Failed to fetch')) {
        this.offline = true;
        return { success: true, medicines: this._getMockMedicines() };
      }
      throw error;
    }
  }

  async getMedicineById(id) {
    return this.request(`/medicines/${id}`);
  }

  async getMedicineCategories() {
    return this.request('/medicines/categories');
  }

  async getLowStockMedicines() {
    return this.request('/medicines/low-stock');
  }

  async addMedicine(medicineData) {
    return this.request('/medicines', 'POST', medicineData);
  }

  async updateMedicine(id, updates) {
    return this.request(`/medicines/${id}`, 'PUT', updates);
  }

  async deleteMedicine(id) {
    return this.request(`/medicines/${id}`, 'DELETE');
  }

  // Prescription methods
  async getPrescriptions(params = {}) {
    const query = new URLSearchParams(params).toString();
    return this.request(`/prescriptions${query ? `?${query}` : ''}`);
  }

  async getPendingPrescriptions() {
    return this.request('/prescriptions/pending');
  }

  async getPrescriptionById(id) {
    return this.request(`/prescriptions/${id}`);
  }

  async addPrescription(prescriptionData) {
    return this.request('/prescriptions', 'POST', prescriptionData);
  }

  async verifyPrescription(id, status, notes = '') {
    return this.request(`/prescriptions/${id}/verify`, 'PUT', { status, notes });
  }

  // Order methods
  async getOrders(params = {}) {
    const query = new URLSearchParams(params).toString();
    try {
      return await this.request(`/orders${query ? `?${query}` : ''}`);
    } catch (error) {
      const msg = error.message || '';
      if (msg.includes('Failed to fetch') || msg.includes('401') || msg.includes('Invalid token')) {
        this.offline = true;
        const orders = this._getMockOrders();
        return { success: true, count: orders.length, orders };
      }
      throw error;
    }
  }

  async getPendingOrders() {
    return this.request('/orders/pending');
  }

  async getOrderById(id) {
    try {
      return await this.request(`/orders/${id}`);
    } catch (error) {
      const msg = error.message || '';
      if (msg.includes('Failed to fetch') || msg.includes('401') || msg.includes('Invalid token')) {
        this.offline = true;
        const orders = this._getMockOrders();
        const found = orders.find(o => String(o.id) === String(id) || o.order_number === id);
        if (!found) return { success: false, message: 'Order not found (offline)' };
        return { success: true, order: found };
      }
      throw error;
    }
  }

  async createOrder(orderData) {
    if (!this.token) {
      return { success: false, status: 401, message: 'Authentication required' };
    }

    try {
      const res = await this.request('/orders', 'POST', orderData);
      
      // Sync to manager portal if successful
      if (res.success) {
        await this.syncToManagerPortal(res.order);
        
        // If prescription order, sync to pharmacist portal
        if (orderData.prescription_required || (orderData.items && orderData.items.some(item => item.prescription_required))) {
          await this.syncToPharmacistPortal(res.order);
        }
      }
      
      return res;
    } catch (error) {
      const msg = error.message || '';
      if (msg.includes('Failed to fetch') || msg.includes('401') || msg.includes('Invalid token')) {
        this.offline = true;
        const result = this._mockCreateOrder(orderData);
        
        // Sync to manager portal for offline mode
        if (result.success) {
          await this.syncToManagerPortal(result.order);
          
          // If prescription order, sync to pharmacist portal
          if (orderData.prescription_required || (orderData.items && orderData.items.some(item => item.prescription_required))) {
            await this.syncToPharmacistPortal(result.order);
          }
        }
        
        return result;
      }
      throw error;
    }
  }

  async processPayment(orderId, paymentData) {
    try {
      const res = await this.request(`/orders/${orderId}/payment`, 'POST', paymentData);
      return res;
    } catch (error) {
      const msg = error.message || '';
      if (msg.includes('Failed to fetch') || msg.includes('401') || msg.includes('Invalid token')) {
        this.offline = true;
        return this._mockProcessPayment(orderId, paymentData);
      }
      throw error;
    }
  }

  // NEW: Sync order to Manager portal
  async syncToManagerPortal(orderData) {
    try {
      let managerOrders = JSON.parse(localStorage.getItem(this._mockManagerOrdersKey)) || [];
      
      const managerOrder = {
        id: orderData.id || Date.now(),
        orderId: orderData.order_number || `ORD-${Date.now()}`,
        customer: orderData.customer_name || this.user?.name || 'Guest Customer',
        customerEmail: orderData.customer_email || this.user?.email || 'guest@example.com',
        amount: orderData.final_amount || orderData.total_amount || 0,
        items: orderData.items || [],
        status: 'Pending',
        date: orderData.created_at || new Date().toISOString(),
        paymentMethod: orderData.payment_method || 'Cash on Delivery',
        prescriptionRequired: orderData.prescription_required || false,
        source: 'customer_portal'
      };
      
      // Check if order already exists
      const existingIndex = managerOrders.findIndex(o => o.orderId === managerOrder.orderId);
      if (existingIndex !== -1) {
        managerOrders[existingIndex] = managerOrder;
      } else {
        managerOrders.push(managerOrder);
      }
      
      localStorage.setItem(this._mockManagerOrdersKey, JSON.stringify(managerOrders));
      console.log('✅ Order synced to Manager portal');
      return { success: true };
    } catch (error) {
      console.error('Failed to sync to Manager portal:', error);
      return { success: false, error: error.message };
    }
  }

  // NEW: Sync prescription to Pharmacist portal
  async syncToPharmacistPortal(orderData) {
    try {
      let pharmacistPrescriptions = JSON.parse(localStorage.getItem(this._mockPharmacistPrescriptionsKey)) || [];
      
      const prescription = {
        id: Date.now(),
        prescriptionId: `PRES-${Date.now()}`,
        orderId: orderData.order_number || `ORD-${Date.now()}`,
        patientName: orderData.customer_name || this.user?.name || 'Guest Patient',
        doctorName: 'Dr. Smith',
        date: new Date().toISOString(),
        status: 'Pending Verification',
        details: orderData.prescription_details || 'Prescription order details',
        medicines: orderData.items || [],
        customerContact: orderData.customer_email || this.user?.email || 'N/A',
        source: 'customer_portal'
      };
      
      pharmacistPrescriptions.push(prescription);
      localStorage.setItem(this._mockPharmacistPrescriptionsKey, JSON.stringify(pharmacistPrescriptions));
      console.log('✅ Prescription synced to Pharmacist portal');
      return { success: true };
    } catch (error) {
      console.error('Failed to sync to Pharmacist portal:', error);
      return { success: false, error: error.message };
    }
  }

  // NEW: Get orders for Manager portal
  async getManagerOrders() {
    try {
      const orders = JSON.parse(localStorage.getItem(this._mockManagerOrdersKey)) || [];
      return { success: true, orders };
    } catch (error) {
      console.error('Failed to get manager orders:', error);
      return { success: false, orders: [] };
    }
  }

  // NEW: Get prescriptions for Pharmacist portal
  async getPharmacistPrescriptions() {
    try {
      const prescriptions = JSON.parse(localStorage.getItem(this._mockPharmacistPrescriptionsKey)) || [];
      const pending = prescriptions.filter(p => p.status === 'Pending Verification');
      return { success: true, prescriptions: pending };
    } catch (error) {
      console.error('Failed to get pharmacist prescriptions:', error);
      return { success: false, prescriptions: [] };
    }
  }

  // NEW: Verify prescription (Pharmacist portal)
  async verifyPrescriptionPharma(prescriptionId, status) {
    try {
      let prescriptions = JSON.parse(localStorage.getItem(this._mockPharmacistPrescriptionsKey)) || [];
      const index = prescriptions.findIndex(p => p.id === prescriptionId || p.prescriptionId === prescriptionId);
      
      if (index !== -1) {
        prescriptions[index].status = status;
        prescriptions[index].verifiedBy = 'Pharmacist';
        prescriptions[index].verifiedDate = new Date().toISOString();
        
        // Update corresponding order in manager portal
        const orderId = prescriptions[index].orderId;
        let managerOrders = JSON.parse(localStorage.getItem(this._mockManagerOrdersKey)) || [];
        const orderIndex = managerOrders.findIndex(o => o.orderId === orderId);
        
        if (orderIndex !== -1) {
          managerOrders[orderIndex].prescriptionVerified = true;
          managerOrders[orderIndex].prescriptionVerifiedDate = new Date().toISOString();
          managerOrders[orderIndex].prescriptionStatus = status;
          localStorage.setItem(this._mockManagerOrdersKey, JSON.stringify(managerOrders));
        }
        
        localStorage.setItem(this._mockPharmacistPrescriptionsKey, JSON.stringify(prescriptions));
        return { success: true };
      }
      return { success: false, message: 'Prescription not found' };
    } catch (error) {
      console.error('Failed to verify prescription:', error);
      return { success: false, error: error.message };
    }
  }

  // Cart methods
  async getCart() {
    if (!this.token) {
      return { success: true, cart: this._getMockCart() };
    }

    try {
      const res = await this.request('/cart');
      return res;
    } catch (error) {
      const msg = error.message || '';
      if (msg.includes('Failed to fetch') || msg.includes('401') || msg.includes('Invalid token')) {
        this.offline = true;
        return { success: true, cart: this._getMockCart() };
      }
      throw error;
    }
  }

  async addToCart(medicineId, quantity = 1) {
    if (!this.token) {
      return this._mockAddToCart(medicineId, quantity);
    }

    try {
      const res = await this.request('/cart', 'POST', { medicine_id: medicineId, quantity });
      return res;
    } catch (error) {
      const msg = error.message || '';
      if (msg.includes('Failed to fetch') || msg.includes('401') || msg.includes('Invalid token')) {
        this.offline = true;
        return this._mockAddToCart(medicineId, quantity);
      }
      throw error;
    }
  }

  async removeFromCart(medicineId) {
    try {
      const res = await this.request(`/cart/${medicineId}`, 'DELETE');
      return res;
    } catch (error) {
      if (error.message && error.message.includes('Failed to fetch')) {
        this.offline = true;
        return this._mockRemoveFromCart(medicineId);
      }
      throw error;
    }
  }

  async updateCartItem(medicineId, quantity) {
    await this.removeFromCart(medicineId);
    return this.addToCart(medicineId, quantity);
  }

  async clearCart() {
    const cart = await this.getCart();
    if (cart.success) {
      for (const item of cart.cart) {
        await this.removeFromCart(item.medicine_id);
      }
    }
    return { success: true, message: 'Cart cleared' };
  }

  // Dashboard stats
  async getDashboardStats() {
    return this.request('/dashboard/stats');
  }

  /* ---------------------- Mock / Offline helpers ---------------------- */
  _ensureMockData() {
    if (!localStorage.getItem(this._mockMedsKey)) {
      const defaultMeds = [
        { id: 1, name: 'Paracetamol', description: 'Pain reliever', price: 5.00, stock: 50, category: 'Analgesic', prescription_required: false },
        { id: 2, name: 'Amoxicillin', description: 'Antibiotic', price: 12.50, stock: 30, category: 'Antibiotic', prescription_required: true },
        { id: 3, name: 'Insulin', description: 'Diabetes care', price: 25.00, stock: 10, category: 'Diabetes', prescription_required: true },
        { id: 4, name: 'Aspirin', description: 'Pain & fever', price: 4.25, stock: 80, category: 'Analgesic', prescription_required: false }
      ];
      localStorage.setItem(this._mockMedsKey, JSON.stringify(defaultMeds));
    }

    if (!localStorage.getItem(this._mockCartKey)) {
      localStorage.setItem(this._mockCartKey, JSON.stringify([]));
    }

    if (!localStorage.getItem(this._mockManagerOrdersKey)) {
      localStorage.setItem(this._mockManagerOrdersKey, JSON.stringify([]));
    }

    if (!localStorage.getItem(this._mockPharmacistPrescriptionsKey)) {
      localStorage.setItem(this._mockPharmacistPrescriptionsKey, JSON.stringify([]));
    }
  }

  _getMockMedicines() {
    this._ensureMockData();
    // Prefer the actual `medicines` key if it's present (keeps offline mock in sync with manager changes)
    const live = localStorage.getItem('medicines');
    if (live) {
      try {
        return JSON.parse(live);
      } catch (e) {
        console.warn('api-service: failed to parse live medicines, falling back to mock', e);
      }
    }
    return JSON.parse(localStorage.getItem(this._mockMedsKey));
  }

  _getMockCart() {
    this._ensureMockData();
    const meds = this._getMockMedicines();
    const raw = JSON.parse(localStorage.getItem(this._mockCartKey));
    return raw.map(entry => {
      const entryId = Number(entry.medicine_id);
      const med = meds.find(m => Number(m.id) === entryId) || {};
      return {
        medicine_id: entryId,
        quantity: entry.quantity,
        name: med.name || 'Unknown',
        price: med.price || 0,
        category: med.category || '',
        prescription_required: med.prescription_required || false
      };
    });
  }

  _ensureMockUsers() {
    if (!localStorage.getItem(this._mockUsersKey)) {
      const defaultUsers = [
        { id: 1, name: 'Demo Customer', email: 'customer@example.com', password: 'demo123', role: 'customer' }
      ];
      localStorage.setItem(this._mockUsersKey, JSON.stringify(defaultUsers));
    }
  }

  _mockRegisterUser(name, email, password) {
    this._ensureMockData();
    this._ensureMockUsers();
    const users = JSON.parse(localStorage.getItem(this._mockUsersKey));
    if (users.find(u => u.email === email)) {
      return { success: false, message: 'Email already registered (offline)' };
    }
    const newUser = { id: Date.now(), name, email, password, role: 'customer' };
    users.push(newUser);
    localStorage.setItem(this._mockUsersKey, JSON.stringify(users));
    return { success: true, user: { email: newUser.email, name: newUser.name, role: newUser.role }, message: 'Registered (offline)' };
  }

  _mockLoginUser(email, password) {
    this._ensureMockUsers();
    const users = JSON.parse(localStorage.getItem(this._mockUsersKey));
    const found = users.find(u => u.email === email && u.password === password);
    if (found) {
      return { success: true, user: { email: found.email, name: found.name, role: found.role } };
    }
    return { success: false, message: 'Invalid credentials (offline)' };
  }

  _mockAddToCart(medicineId, quantity = 1) {
    this._ensureMockData();
    const cart = JSON.parse(localStorage.getItem(this._mockCartKey));
    const mid = Number(medicineId);
    const existing = cart.find(c => Number(c.medicine_id) === mid);
    if (existing) {
      existing.quantity = Number(existing.quantity || 0) + Number(quantity || 0);
    } else {
      cart.push({ medicine_id: mid, quantity: Number(quantity || 0) });
    }
    localStorage.setItem(this._mockCartKey, JSON.stringify(cart));
    return { success: true, message: 'Added to cart (offline)', cart: this._getMockCart() };
  }

  _mockRemoveFromCart(medicineId) {
    this._ensureMockData();
    let cart = JSON.parse(localStorage.getItem(this._mockCartKey));
    const mid = Number(medicineId);
    cart = cart.filter(c => Number(c.medicine_id) !== mid);
    localStorage.setItem(this._mockCartKey, JSON.stringify(cart));
    return { success: true, cart: this._getMockCart() };
  }

  _ensureMockOrders() {
    if (!localStorage.getItem(this._mockOrdersKey)) {
      localStorage.setItem(this._mockOrdersKey, JSON.stringify([]));
    }
  }

  _getMockOrders() {
    this._ensureMockOrders();
    return JSON.parse(localStorage.getItem(this._mockOrdersKey));
  }

  _mockCreateOrder(orderData) {
    this._ensureMockData();
    this._ensureMockOrders();

    const meds = this._getMockMedicines();

    let total_amount = 0;
    let prescription_required = false;
    const items = (orderData.items || []).map(it => {
      const med = meds.find(m => m.id === it.medicine_id) || {};
      const price = typeof it.price === 'number' ? it.price : (med.price || 0);
      const qty = it.quantity || 1;
      const total = price * qty;
      total_amount += total;
      
      if (med.prescription_required) {
        prescription_required = true;
      }
      
      return {
        medicine_id: it.medicine_id,
        name: med.name || 'Unknown',
        quantity: qty,
        price,
        total,
        prescription_required: med.prescription_required || false
      };
    });

    const tax = +(total_amount * 0.10).toFixed(2);
    const final_amount = +(total_amount + tax).toFixed(2);

    const newOrder = {
      id: Date.now(),
      order_number: `ORD-${Date.now()}`,
      customer_name: orderData.customer_name || this.user?.name || 'Guest Customer',
      customer_email: orderData.customer_email || this.user?.email || 'guest@example.com',
      items,
      total_amount,
      tax_amount: tax,
      final_amount,
      status: 'pending',
      prescription_required,
      created_at: new Date().toISOString(),
      payment_method: orderData.payment_method || 'cash'
    };

    const orders = this._getMockOrders();
    orders.push(newOrder);
    localStorage.setItem(this._mockOrdersKey, JSON.stringify(orders));

    return { success: true, message: 'Order created (offline)', order: newOrder };
  }

  _mockProcessPayment(orderId, paymentData) {
    this._ensureMockOrders();
    const orders = this._getMockOrders();
    const order = orders.find(o => String(o.id) === String(orderId) || o.order_number === orderId);
    if (!order) {
      return { success: false, message: 'Order not found (offline)' };
    }

    order.status = 'completed';
    order.payment_method = paymentData.payment_method || 'cash';
    order.payment_status = paymentData.payment_status || 'success';
    order.completed_date = new Date().toISOString();

    localStorage.setItem(this._mockOrdersKey, JSON.stringify(orders));

    const receipt = `RCPT-${Date.now()}`;

    return { success: true, message: 'Payment processed (offline)', receipt_number: receipt };
  }
}

// Create global instance
window.api = new APIService();