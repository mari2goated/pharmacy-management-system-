// ============================================
// PHARMACY MANAGEMENT SYSTEM - CORE SCRIPT
// ============================================

// Global state
let currentUser = null;
let currentRole = null;
let currentPage = 'dashboard';

// Shopping cart for customer portal
let shoppingCart = JSON.parse(localStorage.getItem('customer-cart')) || [];

// ============================================
// INITIALIZATION
// ============================================

function initApp() {
    initializeData();
    setupEventListeners();
    checkSession();
}

function initializeData() {
    // Initialize medicines (if not exists)
    if (!localStorage.getItem('medicines')) {
        const medicines = [
            { id: 1, name: 'Amoxicillin 500mg', stock: 150, price: 25.99, category: 'Antibiotic', status: 'in-stock', description: 'For bacterial infections', minStock: 20 },
            { id: 2, name: 'Paracetamol 500mg', stock: 200, price: 5.99, category: 'Pain Relief', status: 'in-stock', description: 'For fever and pain', minStock: 50 },
            { id: 3, name: 'Cetirizine 10mg', stock: 85, price: 8.50, category: 'Allergy', status: 'in-stock', description: 'For allergy relief', minStock: 30 },
            { id: 4, name: 'Omeprazole 20mg', stock: 45, price: 15.80, category: 'Gastric', status: 'in-stock', description: 'For acid reflux', minStock: 20 },
            { id: 5, name: 'Metformin 850mg', stock: 12, price: 12.75, category: 'Diabetes', status: 'low-stock', description: 'For diabetes management', minStock: 20 },
            { id: 6, name: 'Atorvastatin 20mg', stock: 80, price: 28.25, category: 'Cholesterol', status: 'in-stock', description: 'For cholesterol control', minStock: 15 },
            { id: 7, name: 'Ventolin Inhaler', stock: 25, price: 32.50, category: 'Respiratory', status: 'in-stock', description: 'For asthma relief', minStock: 10 },
            { id: 8, name: 'Ibuprofen 400mg', stock: 180, price: 8.99, category: 'Pain Relief', status: 'in-stock', description: 'For pain and inflammation', minStock: 40 }
        ];
        localStorage.setItem('medicines', JSON.stringify(medicines));
        if (typeof normalizeMedicines === 'function') normalizeMedicines();
        if (typeof notifyMedicinesUpdated === 'function') notifyMedicinesUpdated();
    }
    
    // Normalize medicines (ensure status matches stock)
    function normalizeMedicines() {
        try {
            const raw = localStorage.getItem('medicines');
            if (!raw) return;
            let meds = JSON.parse(raw);
            if (!Array.isArray(meds)) return;
            meds = meds.map(m => {
                m.stock = Number(m.stock) || 0;
                if (m.stock <= 0) m.status = 'out-of-stock';
                else if (m.minStock && m.stock < m.minStock) m.status = 'low-stock';
                else m.status = 'in-stock';
                return m;
            });
            localStorage.setItem('medicines', JSON.stringify(meds));
        } catch (e) {
            console.error('normalizeMedicines failed', e);
        }
    }
    
    // Initialize customer orders from portal (if not exists)
    if (!localStorage.getItem('customer-portal-orders')) {
        localStorage.setItem('customer-portal-orders', JSON.stringify([]));
    }
    
    // Initialize cashier pending orders from portal (if not exists)
    if (!localStorage.getItem('cashier-pending-orders')) {
        localStorage.setItem('cashier-pending-orders', JSON.stringify([]));
    }
    
    // Initialize prescriptions (if not exists)
    if (!localStorage.getItem('prescriptions')) {
        const prescriptions = [
            { 
                id: 1, 
                customer: 'customer@example.com', 
                patientName: 'John Doe', 
                doctorName: 'Dr. Smith', 
                details: 'Amoxicillin 500mg - 1 tab 3 times daily for 7 days\nParacetamol 500mg - as needed for fever', 
                date: '2023-10-10', 
                status: 'Verified',
                medicines: ['Amoxicillin 500mg', 'Paracetamol 500mg'],
                verifiedBy: 'pharmacist@example.com',
                verifiedDate: '2023-10-10'
            },
            { 
                id: 2, 
                customer: 'customer@example.com', 
                patientName: 'John Doe', 
                doctorName: 'Dr. Johnson', 
                details: 'Cetirizine 10mg - 1 tab daily for allergies', 
                date: '2023-10-12', 
                status: 'Pending Verification',
                medicines: ['Cetirizine 10mg']
            }
        ];
        localStorage.setItem('prescriptions', JSON.stringify(prescriptions));
    }
    
    // Initialize orders (if not exists)
    if (!localStorage.getItem('orders')) {
        const orders = [
            { 
                id: 1, 
                prescriptionId: 1, 
                customer: 'customer@example.com', 
                amount: 45.50, 
                date: '2023-10-10', 
                status: 'Completed', 
                medicines: ['Amoxicillin 500mg', 'Paracetamol 500mg'],
                paymentMethod: 'Credit Card',
                receiptNo: 'RC-001',
                processedBy: 'cashier@example.com'
            },
            { 
                id: 2, 
                prescriptionId: 2, 
                customer: 'customer@example.com', 
                amount: 32.25, 
                date: '2023-10-15', 
                status: 'Pending Payment', 
                medicines: ['Omeprazole 20mg'],
                paymentMethod: 'Cash',
                receiptNo: 'RC-002'
            }
        ];
        localStorage.setItem('orders', JSON.stringify(orders));
    }
    
    // Initialize users (if not exists)
    if (!localStorage.getItem('users')) {
        const users = [
            { 
                username: 'customer@example.com', 
                password: 'demo123', 
                role: 'customer', 
                name: 'John Doe', 
                email: 'customer@example.com', 
                phone: '+1 234 567 8900',
                address: '123 Main Street, City',
                joined: '2023-01-15'
            },
            { 
                username: 'pharmacist@example.com', 
                password: 'demo123', 
                role: 'pharmacist', 
                name: 'Dr. Sarah Johnson', 
                email: 'pharmacist@example.com', 
                phone: '+1 234 567 8901',
                license: 'PH-123456',
                shift: '9:00 AM - 6:00 PM'
            },
            { 
                username: 'cashier@example.com', 
                password: 'demo123', 
                role: 'cashier', 
                name: 'Michael Chen', 
                email: 'cashier@example.com', 
                phone: '+1 234 567 8902',
                employeeId: 'CSH-7890',
                shift: '10:00 AM - 7:00 PM'
            },
            { 
                username: 'manager@example.com', 
                password: 'demo123', 
                role: 'manager', 
                name: 'David Miller', 
                email: 'manager@example.com', 
                phone: '+1 234 567 8903',
                employeeId: 'MGR-001',
                department: 'Pharmacy Operations'
            },
            { 
                username: 'supplier@example.com', 
                password: 'demo123', 
                role: 'supplier', 
                name: 'James Anderson', 
                email: 'supplier@example.com', 
                phone: '+1 234 567 8904',
                company: 'MediSupplies Inc.',
                address: '789 Supplier Ave, Industrial Park'
            }
        ];
        localStorage.setItem('users', JSON.stringify(users));
    }
    
    // Initialize stock requests (if not exists)
    if (!localStorage.getItem('stockRequests')) {
        const stockRequests = [
            {
                id: 1,
                medicineId: 5,
                medicineName: 'Metformin 850mg',
                requestedBy: 'manager@example.com',
                requestedDate: '2023-10-14',
                quantity: 100,
                status: 'Pending',
                supplierId: 'supplier@example.com'
            }
        ];
        localStorage.setItem('stockRequests', JSON.stringify(stockRequests));
    }
    
    // Initialize deliveries (if not exists)
    if (!localStorage.getItem('deliveries')) {
        const deliveries = [
            {
                id: 1,
                requestId: 1,
                medicineId: 5,
                medicineName: 'Metformin 850mg',
                quantity: 100,
                supplier: 'supplier@example.com',
                deliveryDate: '2023-10-16',
                status: 'Pending'
            }
        ];
        localStorage.setItem('deliveries', JSON.stringify(deliveries));
    }
}

function setupEventListeners() {
    // Role card selection
    document.querySelectorAll('.role-card').forEach(card => {
        card.addEventListener('click', function() {
            const role = this.getAttribute('data-role');
            selectRole(role);
        });
    });
    
    // Login form submission
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
        loginForm.addEventListener('submit', handleLogin);
    }
}

// Cross-tab/page sync: when medicines change in localStorage, refresh relevant views
window.addEventListener('storage', (e) => {
    if (!e) return;
    // React to either direct medicines writes or the timestamp key used to force updates
    if (!['medicines','medicines_update_ts'].includes(e.key)) return;
    console.debug('storage event: medicines updated (key=', e.key, ')');
    try { if (typeof loadInventoryTable === 'function') loadInventoryTable(); } catch (err) { /* ignore */ }
    try { if (typeof updateStats === 'function') updateStats(); } catch (err) { /* ignore */ }
    try { if (typeof loadInventory === 'function') loadInventory(); } catch (err) { /* ignore */ }
    try { if (typeof loadMedicines === 'function') loadMedicines(); } catch (err) { /* ignore */ }
    try { if (typeof loadInventoryManagement === 'function') loadInventoryManagement(); } catch (err) { /* ignore */ }
    try { if (typeof updateProfileStats === 'function') updateProfileStats(); } catch (err) { /* ignore */ }
});

// Notify other parts of the app (same tab) that medicines were updated
function notifyMedicinesUpdated() {
    try {
        // Ensure statuses are normalized before notifying (stock -> status)
        if (typeof normalizeMedicines === 'function') normalizeMedicines();
        // Call common update functions if present
        if (typeof loadInventoryTable === 'function') loadInventoryTable();
        if (typeof updateStats === 'function') updateStats();
        if (typeof loadInventory === 'function') loadInventory();
        if (typeof loadMedicines === 'function') loadMedicines();
        if (typeof loadInventoryManagement === 'function') loadInventoryManagement();
        if (typeof updateProfileStats === 'function') updateProfileStats();
        // Dispatch a custom event for other listeners
        window.dispatchEvent(new CustomEvent('medicinesUpdated'));
        // Bump a timestamp key so other tabs always get a storage event
        try { localStorage.setItem('medicines_update_ts', Date.now().toString()); } catch (e) { /* ignore */ }
    } catch (err) {
        console.debug('notifyMedicinesUpdated error', err);
    }
}

// Global listener for medicinesUpdated custom event (useful for pharmacist page and manager page)
window.addEventListener('medicinesUpdated', () => {
    try { if (typeof loadInventoryTable === 'function') loadInventoryTable(); } catch (e) { /* ignore */ }
    try { if (typeof loadInventory === 'function') loadInventory(); } catch (e) { /* ignore */ }
    try { if (typeof loadMedicines === 'function') loadMedicines(); } catch (e) { /* ignore */ }
});

function checkSession() {
    const user = sessionStorage.getItem('currentUser');
    const role = sessionStorage.getItem('currentRole');
    
    if (user && role) {
        currentUser = JSON.parse(user);
        currentRole = role;
        showDashboard();
    } else {
        showLoginScreen();
    }
}

// ============================================
// LOGIN/LOGOUT FUNCTIONS
// ============================================

function selectRole(role) {
    // Update selected role UI
    document.querySelectorAll('.role-card').forEach(card => {
        card.classList.remove('selected');
    });
    document.querySelector(`.role-card[data-role="${role}"]`).classList.add('selected');
    
    // Update login form
    document.getElementById('selected-role').value = role;
    document.getElementById('login-title').textContent = `${role.charAt(0).toUpperCase() + role.slice(1)} Login`;
    
    // Auto-fill demo credentials
    document.getElementById('username').value = `${role}@example.com`;
    document.getElementById('password').value = 'demo123';
    document.getElementById('username').focus();
}

function handleLogin(event) {
    event.preventDefault();
    
    const role = document.getElementById('selected-role').value;
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;
    
    // Get users from localStorage
    const users = JSON.parse(localStorage.getItem('users')) || [];
    
    // Find user
    const user = users.find(u => 
        u.username === username && 
        u.password === password && 
        u.role === role
    );
    
    if (user) {
        currentUser = user;
        currentRole = role;
        
        // Store session
        sessionStorage.setItem('currentUser', JSON.stringify(user));
        sessionStorage.setItem('currentRole', role);
        
        // Show dashboard
        showDashboard();
    } else {
        showMessage('Invalid credentials! Please try again.', 'error');
    }
}

function logout() {
    // Confirm logout
    if (!confirm('Are you sure you want to logout?')) return;

    currentUser = null;
    currentRole = null;

    // Clear session storage keys
    try {
        sessionStorage.removeItem('currentUser');
        sessionStorage.removeItem('currentRole');
    } catch (e) { /* ignore */ }

    // Also clear common auth keys from localStorage to ensure logout across portals
    try {
        localStorage.removeItem('user');
        localStorage.removeItem('token');
        localStorage.removeItem('role');
    } catch (e) {
        console.warn('Could not clear localStorage auth keys', e);
    }

    // If this is an SPA with a login-screen element, show it; otherwise redirect to login page in same folder
    try {
        if (document.getElementById('login-screen')) {
            showLoginScreen();
            return;
        }
    } catch (e) { /* ignore */ }

    // Redirect to login.html located alongside this page if present; use replace to avoid back navigation to protected pages
    try {
        window.location.replace('login.html');
    } catch (e) {
        window.location.reload();
    }
}

// ============================================
// VIEW MANAGEMENT
// ============================================

function showLoginScreen() {
    document.getElementById('login-screen').style.display = 'flex';
    document.getElementById('dashboard-screen').style.display = 'none';
}

function showDashboard() {
    document.getElementById('login-screen').style.display = 'none';
    document.getElementById('dashboard-screen').style.display = 'block';
    
    // Update UI based on role
    updateDashboardUI();
    
    // Load dashboard content
    loadPage('dashboard');
}

function updateDashboardUI() {
    // Update role title
    const roleTitle = document.getElementById('role-title');
    roleTitle.textContent = `${currentRole.charAt(0).toUpperCase() + currentRole.slice(1)} Dashboard`;
    
    // Update user info
    document.getElementById('user-name').textContent = currentUser.name;
    document.getElementById('user-role').textContent = currentRole.charAt(0).toUpperCase() + currentRole.slice(1);
    
    // Update avatar with initials
    const initials = currentUser.name.split(' ').map(n => n[0]).join('');
    document.getElementById('user-avatar').textContent = initials;
    
    // Load navigation based on role
    loadNavigation();
}

function loadNavigation() {
    const navContainer = document.getElementById('sidebar-nav');
    
    let navHTML = '';
    
    switch(currentRole) {
        case 'customer':
            navHTML = `
                <a href="#" class="nav-item ${currentPage === 'dashboard' ? 'active' : ''}" onclick="loadPage('dashboard')">
                    <i class="fas fa-tachometer-alt"></i>
                    <span>Dashboard</span>
                </a>
                <a href="#" class="nav-item ${currentPage === 'prescriptions' ? 'active' : ''}" onclick="loadPage('prescriptions')">
                    <i class="fas fa-prescription"></i>
                    <span>Prescriptions</span>
                </a>
                <a href="#" class="nav-item ${currentPage === 'medicines' ? 'active' : ''}" onclick="loadPage('medicines')">
                    <i class="fas fa-capsules"></i>
                    <span>Browse Medicines</span>
                </a>
                <a href="#" class="nav-item ${currentPage === 'orders' ? 'active' : ''}" onclick="loadPage('orders')">
                    <i class="fas fa-shopping-cart"></i>
                    <span>My Orders</span>
                </a>
                <a href="#" class="nav-item ${currentPage === 'profile' ? 'active' : ''}" onclick="loadPage('profile')">
                    <i class="fas fa-user-circle"></i>
                    <span>Profile</span>
                </a>
            `;
            break;
            
        case 'pharmacist':
            navHTML = `
                <a href="#" class="nav-item ${currentPage === 'dashboard' ? 'active' : ''}" onclick="loadPage('dashboard')">
                    <i class="fas fa-tachometer-alt"></i>
                    <span>Dashboard</span>
                </a>
                <a href="#" class="nav-item ${currentPage === 'verify-prescriptions' ? 'active' : ''}" onclick="loadPage('verify-prescriptions')">
                    <i class="fas fa-prescription"></i>
                    <span>Verify Prescriptions</span>
                </a>
                <a href="#" class="nav-item ${currentPage === 'inventory' ? 'active' : ''}" onclick="loadPage('inventory')">
                    <i class="fas fa-boxes"></i>
                    <span>Inventory</span>
                </a>
                <a href="#" class="nav-item ${currentPage === 'profile' ? 'active' : ''}" onclick="loadPage('profile')">
                    <i class="fas fa-user-circle"></i>
                    <span>Profile</span>
                </a>
            `;
            break;
            
        case 'cashier':
            navHTML = `
                <a href="#" class="nav-item ${currentPage === 'dashboard' ? 'active' : ''}" onclick="loadPage('dashboard')">
                    <i class="fas fa-tachometer-alt"></i>
                    <span>Dashboard</span>
                </a>
                <a href="#" class="nav-item ${currentPage === 'pending-orders' ? 'active' : ''}" onclick="loadPage('pending-orders')">
                    <i class="fas fa-cash-register"></i>
                    <span>Pending Orders</span>
                </a>
                <a href="#" class="nav-item ${currentPage === 'portal-orders' ? 'active' : ''}" onclick="loadPage('portal-orders')">
                    <i class="fas fa-globe"></i>
                    <span>Portal Orders</span>
                </a>
                <a href="#" class="nav-item ${currentPage === 'transactions' ? 'active' : ''}" onclick="loadPage('transactions')">
                    <i class="fas fa-history"></i>
                    <span>Transactions</span>
                </a>
                <a href="#" class="nav-item ${currentPage === 'profile' ? 'active' : ''}" onclick="loadPage('profile')">
                    <i class="fas fa-user-circle"></i>
                    <span>Profile</span>
                </a>
            `;
            break;
            
        case 'manager':
            navHTML = `
                <a href="#" class="nav-item ${currentPage === 'dashboard' ? 'active' : ''}" onclick="loadPage('dashboard')">
                    <i class="fas fa-tachometer-alt"></i>
                    <span>Dashboard</span>
                </a>
                <a href="#" class="nav-item ${currentPage === 'inventory-management' ? 'active' : ''}" onclick="loadPage('inventory-management')">
                    <i class="fas fa-boxes"></i>
                    <span>Inventory Management</span>
                </a>
                <a href="#" class="nav-item ${currentPage === 'stock-requests' ? 'active' : ''}" onclick="loadPage('stock-requests')">
                    <i class="fas fa-clipboard-list"></i>
                    <span>Stock Requests</span>
                </a>
                <a href="#" class="nav-item ${currentPage === 'reports' ? 'active' : ''}" onclick="loadPage('reports')">
                    <i class="fas fa-chart-bar"></i>
                    <span>Reports</span>
                </a>
                <a href="#" class="nav-item ${currentPage === 'profile' ? 'active' : ''}" onclick="loadPage('profile')">
                    <i class="fas fa-user-circle"></i>
                    <span>Profile</span>
                </a>
            `;
            break;
            
        case 'supplier':
            navHTML = `
                <a href="#" class="nav-item ${currentPage === 'dashboard' ? 'active' : ''}" onclick="loadPage('dashboard')">
                    <i class="fas fa-tachometer-alt"></i>
                    <span>Dashboard</span>
                </a>
                <a href="#" class="nav-item ${currentPage === 'pending-requests' ? 'active' : ''}" onclick="loadPage('pending-requests')">
                    <i class="fas fa-clipboard-list"></i>
                    <span>Pending Requests</span>
                </a>
                <a href="#" class="nav-item ${currentPage === 'deliveries' ? 'active' : ''}" onclick="loadPage('deliveries')">
                    <i class="fas fa-truck"></i>
                    <span>Deliveries</span>
                </a>
                <a href="#" class="nav-item ${currentPage === 'products' ? 'active' : ''}" onclick="loadPage('products')">
                    <i class="fas fa-box"></i>
                    <span>Products</span>
                </a>
                <a href="#" class="nav-item ${currentPage === 'profile' ? 'active' : ''}" onclick="loadPage('profile')">
                    <i class="fas fa-user-circle"></i>
                    <span>Profile</span>
                </a>
            `;
            break;
    }
    
    navContainer.innerHTML = navHTML;
}

function loadPage(page) {
    currentPage = page;
    
    // Update navigation active state
    loadNavigation();
    
    // Update page title
    const pageTitle = document.getElementById('page-title');
    
    switch(page) {
        case 'dashboard':
            pageTitle.textContent = 'Dashboard';
            break;
        case 'prescriptions':
            pageTitle.textContent = 'Prescriptions';
            break;
        case 'medicines':
            pageTitle.textContent = 'Browse Medicines';
            break;
        case 'orders':
            pageTitle.textContent = 'My Orders';
            break;
        case 'verify-prescriptions':
            pageTitle.textContent = 'Verify Prescriptions';
            break;
        case 'inventory':
            pageTitle.textContent = 'Inventory';
            break;
        case 'pending-orders':
            pageTitle.textContent = 'Pending Orders';
            break;
        case 'portal-orders':
            pageTitle.textContent = 'Portal Orders';
            break;
        case 'transactions':
            pageTitle.textContent = 'Transactions';
            break;
        case 'inventory-management':
            pageTitle.textContent = 'Inventory Management';
            break;
        case 'stock-requests':
            pageTitle.textContent = 'Stock Requests';
            break;
        case 'reports':
            pageTitle.textContent = 'Reports';
            break;
        case 'pending-requests':
            pageTitle.textContent = 'Pending Requests';
            break;
        case 'deliveries':
            pageTitle.textContent = 'Deliveries';
            break;
        case 'products':
            pageTitle.textContent = 'Products';
            break;
        case 'profile':
            pageTitle.textContent = 'Profile';
            break;
    }
    
    // Load page content based on role and page
    const contentBody = document.getElementById('content-body');
    
    switch(currentRole) {
        case 'customer':
            loadCustomerPage(page, contentBody);
            break;
        case 'pharmacist':
            loadPharmacistPage(page, contentBody);
            break;
        case 'cashier':
            loadCashierPage(page, contentBody);
            break;
        case 'manager':
            loadManagerPage(page, contentBody);
            break;
        case 'supplier':
            loadSupplierPage(page, contentBody);
            break;
    }
}

// ============================================
// CUSTOMER FUNCTIONS
// ============================================

function loadCustomerPage(page, container) {
    switch(page) {
        case 'dashboard':
            loadCustomerDashboard(container);
            break;
        case 'prescriptions':
            loadCustomerPrescriptions(container);
            break;
        case 'medicines':
            loadCustomerMedicines(container);
            break;
        case 'orders':
            loadCustomerOrders(container);
            break;
        case 'profile':
            loadProfile(container);
            break;
    }
}

function loadCustomerDashboard(container) {
    const prescriptions = JSON.parse(localStorage.getItem('prescriptions')) || [];
    const orders = JSON.parse(localStorage.getItem('orders')) || [];
    const portalOrders = JSON.parse(localStorage.getItem('customer-portal-orders')) || [];
    
    const userPrescriptions = prescriptions.filter(p => p.customer === currentUser.email);
    const userOrders = orders.filter(o => o.customer === currentUser.email);
    const userPortalOrders = portalOrders.filter(o => o.customer === currentUser.email);
    
    container.innerHTML = `
        <div class="stats-grid">
            <div class="stat-card">
                <h3>${userPrescriptions.length}</h3>
                <p>Total Prescriptions</p>
            </div>
            <div class="stat-card">
                <h3>${userOrders.length + userPortalOrders.length}</h3>
                <p>Total Orders</p>
            </div>
            <div class="stat-card">
                <h3>$${(userOrders.reduce((sum, order) => sum + (order.amount || 0), 0) + 
                      userPortalOrders.reduce((sum, order) => sum + (order.amount || 0), 0)).toFixed(2)}</h3>
                <p>Total Spent</p>
            </div>
            <div class="stat-card">
                <h3>${userOrders.filter(o => o.status === 'Completed').length + 
                      userPortalOrders.filter(o => o.status === 'Completed').length}</h3>
                <p>Completed Orders</p>
            </div>
        </div>
        
        <div class="card">
            <div class="card-header">
                <h2>Quick Actions</h2>
            </div>
            <div class="quick-actions" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 15px;">
                <button class="btn btn-primary" onclick="loadPage('prescriptions')">
                    <i class="fas fa-prescription"></i> Submit Prescription
                </button>
                <button class="btn btn-secondary" onclick="loadPage('medicines')">
                    <i class="fas fa-capsules"></i> Browse Medicines
                </button>
                <button class="btn btn-success" onclick="loadPage('orders')">
                    <i class="fas fa-history"></i> View Orders
                </button>
                <button class="btn btn-info" onclick="openCustomerPortal()">
                    <i class="fas fa-external-link-alt"></i> Customer Portal
                </button>
            </div>
        </div>
        
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-top: 20px;">
            <div class="card">
                <h3>Recent Prescriptions</h3>
                ${userPrescriptions.length > 0 ? `
                    <table class="table">
                        <thead>
                            <tr>
                                <th>Date</th>
                                <th>Doctor</th>
                                <th>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${userPrescriptions.slice(0, 3).map(p => `
                                <tr>
                                    <td>${new Date(p.date).toLocaleDateString()}</td>
                                    <td>${p.doctorName}</td>
                                    <td><span class="badge ${getStatusBadgeClass(p.status)}">${p.status}</span></td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                ` : '<p style="text-align: center; padding: 20px;">No prescriptions yet</p>'}
            </div>
            
            <div class="card">
                <h3>Recent Orders</h3>
                ${userOrders.length > 0 ? `
                    <table class="table">
                        <thead>
                            <tr>
                                <th>Order ID</th>
                                <th>Amount</th>
                                <th>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${[...userOrders, ...userPortalOrders].slice(0, 3).map(o => `
                                <tr>
                                    <td>${o.orderId || `ORD-${o.id}`}</td>
                                    <td>$${o.amount?.toFixed(2) || '0.00'}</td>
                                    <td><span class="badge ${getStatusBadgeClass(o.status)}">${o.status}</span></td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                ` : '<p style="text-align: center; padding: 20px;">No orders yet</p>'}
            </div>
        </div>
    `;
}

function openCustomerPortal() {
    window.open('customer.html', '_blank');
}

function loadCustomerPrescriptions(container) {
    const prescriptions = JSON.parse(localStorage.getItem('prescriptions')) || [];
    const userPrescriptions = prescriptions.filter(p => p.customer === currentUser.email);
    
    container.innerHTML = `
        <div class="card">
            <div class="card-header">
                <h2>Submit New Prescription</h2>
            </div>
            <form id="new-prescription-form" onsubmit="submitCustomerPrescription(event)">
                <div class="form-group">
                    <label for="patientName">Patient Name</label>
                    <input type="text" id="patientName" class="form-control" value="${currentUser.name}" required>
                </div>
                <div class="form-group">
                    <label for="doctorName">Doctor's Name</label>
                    <input type="text" id="doctorName" class="form-control" placeholder="Dr. John Smith" required>
                </div>
                <div class="form-group">
                    <label for="prescriptionDetails">Prescription Details</label>
                    <textarea id="prescriptionDetails" class="form-control" rows="4" 
                              placeholder="Enter medicine names, dosage, frequency, etc.\nExample:\n- Amoxicillin 500mg: 1 tablet 3 times daily for 7 days\n- Paracetamol 500mg: as needed for fever" required></textarea>
                </div>
                <button type="submit" class="btn btn-primary">
                    <i class="fas fa-paper-plane"></i> Submit Prescription
                </button>
            </form>
        </div>
        
        <div class="card">
            <h3>Your Prescriptions</h3>
            ${userPrescriptions.length > 0 ? `
                <div class="table-container">
                    <table class="table">
                        <thead>
                            <tr>
                                <th>Prescription ID</th>
                                <th>Date</th>
                                <th>Doctor</th>
                                <th>Status</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${userPrescriptions.map(p => `
                                <tr>
                                    <td>PRES-${p.id}</td>
                                    <td>${new Date(p.date).toLocaleDateString()}</td>
                                    <td>${p.doctorName}</td>
                                    <td><span class="badge ${getStatusBadgeClass(p.status)}">${p.status}</span></td>
                                    <td>
                                        <button class="btn btn-secondary btn-sm" onclick="viewPrescription(${p.id})">
                                            <i class="fas fa-eye"></i> View
                                        </button>
                                        ${p.status === 'Verified' ? `
                                            <button class="btn btn-primary btn-sm" onclick="placeOrderFromPrescription(${p.id})">
                                                <i class="fas fa-shopping-cart"></i> Order
                                            </button>
                                        ` : ''}
                                    </td>
                                </tr>
                            `).reverse().join('')}
                        </tbody>
                    </table>
                </div>
            ` : '<p style="text-align: center; padding: 30px;">No prescriptions found</p>'}
        </div>
    `;
}

function submitCustomerPrescription(event) {
    event.preventDefault();
    
    const prescriptions = JSON.parse(localStorage.getItem('prescriptions')) || [];
    const newId = prescriptions.length > 0 ? Math.max(...prescriptions.map(p => p.id)) + 1 : 1;
    
    const prescription = {
        id: newId,
        customer: currentUser.email,
        patientName: document.getElementById('patientName').value,
        doctorName: document.getElementById('doctorName').value,
        details: document.getElementById('prescriptionDetails').value,
        date: new Date().toISOString(),
        status: 'Pending Verification',
        medicines: extractMedicinesFromPrescription(document.getElementById('prescriptionDetails').value)
    };
    
    prescriptions.push(prescription);
    localStorage.setItem('prescriptions', JSON.stringify(prescriptions));
    
    showMessage('Prescription submitted successfully! It will be verified by a pharmacist.', 'success');
    loadPage('prescriptions');
}

function extractMedicinesFromPrescription(text) {
    const medicines = JSON.parse(localStorage.getItem('medicines')) || [];
    const extracted = [];
    
    medicines.forEach(med => {
        if (text.toLowerCase().includes(med.name.toLowerCase())) {
            extracted.push(med.name);
        }
    });
    
    return extracted;
}

function viewPrescription(id) {
    const prescriptions = JSON.parse(localStorage.getItem('prescriptions')) || [];
    const prescription = prescriptions.find(p => p.id === id);
    
    if (!prescription) return;
    
    showModal(`
        <h2>Prescription Details</h2>
        <p><strong>Patient:</strong> ${prescription.patientName}</p>
        <p><strong>Doctor:</strong> ${prescription.doctorName}</p>
        <p><strong>Date:</strong> ${new Date(prescription.date).toLocaleDateString()}</p>
        <p><strong>Status:</strong> <span class="badge ${getStatusBadgeClass(prescription.status)}">${prescription.status}</span></p>
        <hr>
        <h3>Prescription:</h3>
        <div style="white-space: pre-line; background: #f8f9fa; padding: 15px; border-radius: 5px;">${prescription.details}</div>
        ${prescription.verifiedBy ? `
            <hr>
            <p><strong>Verified By:</strong> ${prescription.verifiedBy}</p>
            <p><strong>Verified Date:</strong> ${new Date(prescription.verifiedDate).toLocaleDateString()}</p>
        ` : ''}
    `);
}

function placeOrderFromPrescription(prescriptionId) {
    const prescriptions = JSON.parse(localStorage.getItem('prescriptions')) || [];
    const prescription = prescriptions.find(p => p.id === prescriptionId);
    
    if (!prescription) return;
    
    // Calculate total amount
    const medicines = JSON.parse(localStorage.getItem('medicines')) || [];
    let totalAmount = 0;
    let unavailableMedicines = [];
    
    prescription.medicines.forEach(medName => {
        const medicine = medicines.find(m => m.name === medName);
        if (medicine) {
            if (medicine.stock > 0) {
                totalAmount += medicine.price;
            } else {
                unavailableMedicines.push(medName);
            }
        }
    });
    
    if (unavailableMedicines.length > 0) {
        showMessage(`Cannot place order. The following medicines are out of stock: ${unavailableMedicines.join(', ')}`, 'error');
        return;
    }
    
    // Create order
    const orders = JSON.parse(localStorage.getItem('orders')) || [];
    const newOrderId = orders.length > 0 ? Math.max(...orders.map(o => o.id)) + 1 : 1;
    
    const order = {
        id: newOrderId,
        prescriptionId: prescriptionId,
        customer: currentUser.email,
        amount: totalAmount,
        date: new Date().toISOString(),
        status: 'Pending Payment',
        medicines: prescription.medicines,
        receiptNo: `RC-${String(newOrderId).padStart(3, '0')}`
    };
    
    orders.push(order);
    localStorage.setItem('orders', JSON.stringify(orders));
    
    showMessage('Order placed successfully! Please proceed to payment.', 'success');
    loadPage('orders');
}

function loadCustomerMedicines(container) {
    const medicines = JSON.parse(localStorage.getItem('medicines')) || [];
    const availableMedicines = medicines.filter(m => m.status !== 'out-of-stock');
    
    container.innerHTML = `
        <div class="card">
            <h2>Available Medicines</h2>
            <div style="margin-bottom: 20px;">
                <input type="text" id="search-medicine" class="form-control" placeholder="Search medicines..." 
                       onkeyup="searchMedicines()">
            </div>
            
            <div class="medicine-grid" id="medicine-grid">
                ${availableMedicines.map(med => `
                    <div class="medicine-card">
                        <h4>${med.name}</h4>
                        <p><strong>Category:</strong> ${med.category}</p>
                        <p>${med.description}</p>
                        <div class="medicine-price">$${med.price.toFixed(2)}</div>
                        <p><strong>Stock:</strong> ${med.stock} units</p>
                        <p><strong>Status:</strong> <span class="badge ${getStatusBadgeClass(med.status)}">
                            ${med.status === 'out-of-stock' ? 'Out of Stock' : med.status === 'low-stock' ? 'Low Stock' : 'In Stock'}
                        </span></p>
                        <button class="btn btn-primary btn-sm" onclick="addToCart('${med.name}', ${med.price})" 
                                ${med.stock === 0 ? 'disabled' : ''}>
                            <i class="fas fa-cart-plus"></i> Add to Cart
                        </button>
                    </div>
                `).join('')}
            </div>
        </div>
        
        <div class="card" id="cart-section" style="display: none;">
            <h2>Shopping Cart</h2>
            <div id="cart-items"></div>
            <div id="cart-total" style="margin-top: 20px; font-size: 1.2rem; font-weight: bold;"></div>
            <div style="margin-top: 15px; display: flex; gap: 10px;">
                <button class="btn btn-success" onclick="checkoutCart()">
                    <i class="fas fa-check"></i> Proceed to Checkout
                </button>
                <button class="btn btn-secondary" onclick="clearCart()">
                    <i class="fas fa-trash"></i> Clear Cart
                </button>
            </div>
        </div>
    `;
    
    updateCartDisplay();
}

function searchMedicines() {
    const searchTerm = document.getElementById('search-medicine').value.toLowerCase();
    const medicineCards = document.querySelectorAll('.medicine-card');
    
    medicineCards.forEach(card => {
        const medicineName = card.querySelector('h4').textContent.toLowerCase();
        card.style.display = medicineName.includes(searchTerm) ? 'block' : 'none';
    });
}

function addToCart(medicineName, price) {
    // Prefer centralized API cart when available
    if (window.api && typeof window.api.addToCart === 'function') {
        // Try to resolve medicine id from local medicines list
        const meds = JSON.parse(localStorage.getItem('medicines')) || [];
        const med = meds.find(m => m.name === medicineName || String(m.id) === String(medicineName));
        const medId = med ? med.id : medicineName;
        window.api.addToCart(medId, 1).then(res => {
            if (res && res.success) {
                // Sync local view
                updateCartDisplay();
                showMessage(`${medicineName} added to cart!`, 'success');
            } else {
                showMessage((res && res.message) || 'Failed to add to cart', 'error');
            }
        }).catch(err => {
            console.error('API addToCart error:', err);
            showMessage('Failed to add to cart', 'error');
        });
        return;
    }

    shoppingCart.push({ name: medicineName, price: price });
    localStorage.setItem('customer-cart', JSON.stringify(shoppingCart));
    updateCartDisplay();
    showMessage(`${medicineName} added to cart!`, 'success');
}

function updateCartDisplay() {
    const cartSection = document.getElementById('cart-section');
    const cartItems = document.getElementById('cart-items');
    const cartTotal = document.getElementById('cart-total');
    if (!cartSection || !cartItems || !cartTotal) return;

    // If API service is available, prefer server/mock cart for authoritative data
    if (window.api && typeof window.api.getCart === 'function') {
        window.api.getCart().then(result => {
            if (result && result.success) {
                // Flatten API cart into shoppingCart array for compatibility
                shoppingCart = [];
                result.cart.forEach(it => {
                    const qty = Number(it.quantity || 1);
                    for (let i = 0; i < qty; i++) shoppingCart.push({ name: it.name, price: it.price });
                });
                localStorage.setItem('customer-cart', JSON.stringify(shoppingCart));
            } else {
                shoppingCart = JSON.parse(localStorage.getItem('customer-cart')) || [];
            }
            renderShoppingCart();
        }).catch(err => {
            console.error('Error fetching API cart:', err);
            shoppingCart = JSON.parse(localStorage.getItem('customer-cart')) || [];
            renderShoppingCart();
        });
        return;
    }

    // Fallback to local cart
    shoppingCart = JSON.parse(localStorage.getItem('customer-cart')) || shoppingCart || [];
    renderShoppingCart();
}

function renderShoppingCart() {
    const cartSection = document.getElementById('cart-section');
    const cartItems = document.getElementById('cart-items');
    const cartTotal = document.getElementById('cart-total');
    if (!cartSection || !cartItems || !cartTotal) return;

    if (shoppingCart.length === 0) {
        cartSection.style.display = 'none';
        cartItems.innerHTML = '';
        cartTotal.textContent = '';
        return;
    }

    cartSection.style.display = 'block';

    // Group items by medicine
    const groupedCart = {};
    shoppingCart.forEach(item => {
        if (!groupedCart[item.name]) {
            groupedCart[item.name] = { ...item, quantity: 0 };
        }
        groupedCart[item.name].quantity++;
    });

    cartItems.innerHTML = `
        <table class="table">
            <thead>
                <tr>
                    <th>Medicine</th>
                    <th>Price</th>
                    <th>Quantity</th>
                    <th>Total</th>
                    <th>Action</th>
                </tr>
            </thead>
            <tbody>
                ${Object.values(groupedCart).map(item => `
                    <tr>
                        <td>${item.name}</td>
                        <td>$${item.price.toFixed(2)}</td>
                        <td>${item.quantity}</td>
                        <td>$${(item.price * item.quantity).toFixed(2)}</td>
                        <td>
                            <button class="btn btn-danger btn-sm" onclick="removeFromCart('${item.name}')">
                                <i class="fas fa-trash"></i> Remove
                            </button>
                        </td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;

    const total = shoppingCart.reduce((sum, item) => sum + item.price, 0);
    cartTotal.textContent = `Total: $${total.toFixed(2)}`;
}

function removeFromCart(medicineName) {
    if (window.api && typeof window.api.removeFromCart === 'function') {
        // Try to map name to id
        const meds = JSON.parse(localStorage.getItem('medicines')) || [];
        const med = meds.find(m => m.name === medicineName || String(m.id) === String(medicineName));
        const medId = med ? med.id : medicineName;
        window.api.removeFromCart(medId).then(res => {
            if (res && res.success) {
                updateCartDisplay();
                showMessage(`${medicineName} removed from cart`, 'info');
            }
        }).catch(err => {
            console.error('API removeFromCart error:', err);
            showMessage('Failed to remove item', 'error');
        });
        return;
    }

    const index = shoppingCart.findIndex(item => item.name === medicineName);
    if (index !== -1) {
        shoppingCart.splice(index, 1);
        localStorage.setItem('customer-cart', JSON.stringify(shoppingCart));
        updateCartDisplay();
        showMessage(`${medicineName} removed from cart`, 'info');
    }
}

function clearCart() {
    if (window.api && typeof window.api.clearCart === 'function') {
        window.api.clearCart().then(res => {
            if (res && res.success) {
                updateCartDisplay();
                showMessage('Cart cleared', 'info');
            }
        }).catch(err => {
            console.error('API clearCart error:', err);
            showMessage('Failed to clear cart', 'error');
        });
        return;
    }

    shoppingCart = [];
    localStorage.setItem('customer-cart', JSON.stringify(shoppingCart));
    updateCartDisplay();
    showMessage('Cart cleared', 'info');
}

function checkoutCart() {
    if (shoppingCart.length === 0) {
        showMessage('Your cart is empty!', 'error');
        return;
    }
    
    // Check stock availability
    const medicines = JSON.parse(localStorage.getItem('medicines')) || [];
    let unavailableMedicines = [];
    
    shoppingCart.forEach(item => {
        const medicine = medicines.find(m => m.name === item.name);
        if (medicine && medicine.stock === 0) {
            unavailableMedicines.push(item.name);
        }
    });
    
    if (unavailableMedicines.length > 0) {
        showMessage(`Cannot checkout. The following medicines are out of stock: ${unavailableMedicines.join(', ')}`, 'error');
        return;
    }
    
    // Create prescription for OTC medicines
    const prescriptions = JSON.parse(localStorage.getItem('prescriptions')) || [];
    const newPrescriptionId = prescriptions.length > 0 ? Math.max(...prescriptions.map(p => p.id)) + 1 : 1;
    
    const prescription = {
        id: newPrescriptionId,
        customer: currentUser.email,
        patientName: currentUser.name,
        doctorName: 'OTC Purchase',
        details: 'Over-the-counter purchase:\n' + shoppingCart.map(item => `- ${item.name}`).join('\n'),
        date: new Date().toISOString(),
        status: 'Verified', // Auto-verified for OTC
        medicines: [...new Set(shoppingCart.map(item => item.name))] // Unique medicine names
    };
    
    prescriptions.push(prescription);
    
    // Create order
    const orders = JSON.parse(localStorage.getItem('orders')) || [];
    const newOrderId = orders.length > 0 ? Math.max(...orders.map(o => o.id)) + 1 : 1;
    
    const totalAmount = shoppingCart.reduce((sum, item) => sum + item.price, 0);
    
    const order = {
        id: newOrderId,
        prescriptionId: newPrescriptionId,
        customer: currentUser.email,
        amount: totalAmount,
        date: new Date().toISOString(),
        status: 'Pending Payment',
        medicines: [...new Set(shoppingCart.map(item => item.name))],
        receiptNo: `RC-${String(newOrderId).padStart(3, '0')}`
    };
    
    orders.push(order);
    
    // Update localStorage
    localStorage.setItem('prescriptions', JSON.stringify(prescriptions));
    localStorage.setItem('orders', JSON.stringify(orders));
    
    // Clear cart
    shoppingCart = [];
    localStorage.setItem('customer-cart', JSON.stringify(shoppingCart));
    updateCartDisplay();
    
    showMessage('Order placed successfully! Please proceed to payment.', 'success');
    loadPage('orders');
}

function loadCustomerOrders(container) {
    const orders = JSON.parse(localStorage.getItem('orders')) || [];
    const portalOrders = JSON.parse(localStorage.getItem('customer-portal-orders')) || [];
    const userOrders = orders.filter(o => o.customer === currentUser.email);
    const userPortalOrders = portalOrders.filter(o => o.customer === currentUser.email);
    
    const allOrders = [...userOrders, ...userPortalOrders];
    
    container.innerHTML = `
        <div class="card">
            <h2>My Orders</h2>
            ${allOrders.length > 0 ? `
                <div class="table-container">
                    <table class="table">
                        <thead>
                            <tr>
                                <th>Order ID</th>
                                <th>Date</th>
                                <th>Medicines</th>
                                <th>Amount</th>
                                <th>Status</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${allOrders.map(order => `
                                <tr>
                                    <td>${order.orderId || `ORD-${order.id}`}</td>
                                    <td>${new Date(order.date).toLocaleDateString()}</td>
                                    <td>${Array.isArray(order.medicines) ? order.medicines.join(', ') : order.medicines || 'N/A'}</td>
                                    <td>$${order.amount?.toFixed(2) || '0.00'}</td>
                                    <td><span class="badge ${getStatusBadgeClass(order.status)}">${order.status}</span></td>
                                    <td>
                                        ${order.status === 'Pending Payment' ? `
                                            <button class="btn btn-primary btn-sm" onclick="payForOrder('${order.orderId || order.id}')">
                                                <i class="fas fa-credit-card"></i> Pay Now
                                            </button>
                                        ` : ''}
                                        <button class="btn btn-secondary btn-sm" onclick="viewOrder('${order.orderId || order.id}')">
                                            <i class="fas fa-eye"></i> View
                                        </button>
                                        ${order.status === 'Completed' ? `
                                            <button class="btn btn-success btn-sm" onclick="downloadReceipt('${order.orderId || order.id}')">
                                                <i class="fas fa-receipt"></i> Receipt
                                            </button>
                                        ` : ''}
                                    </td>
                                </tr>
                            `).reverse().join('')}
                        </tbody>
                    </table>
                </div>
            ` : '<p style="text-align: center; padding: 30px;">No orders found</p>'}
        </div>
    `;
}

function viewOrder(orderId) {
    const orders = JSON.parse(localStorage.getItem('orders')) || [];
    const portalOrders = JSON.parse(localStorage.getItem('customer-portal-orders')) || [];
    
    // Check in regular orders
    let order = orders.find(o => o.id == orderId || o.orderId == orderId);
    
    // If not found, check in portal orders
    if (!order) {
        order = portalOrders.find(o => o.orderId == orderId);
    }
    
    if (!order) return;
    
    showModal(`
        <h2>Order Details</h2>
        <p><strong>Order ID:</strong> ${order.orderId || `ORD-${order.id}`}</p>
        <p><strong>Date:</strong> ${new Date(order.date).toLocaleDateString()}</p>
        <p><strong>Status:</strong> <span class="badge ${getStatusBadgeClass(order.status)}">${order.status}</span></p>
        <p><strong>Amount:</strong> $${order.amount?.toFixed(2) || '0.00'}</p>
        <p><strong>Medicines:</strong> ${Array.isArray(order.medicines) ? order.medicines.join(', ') : order.medicines || 'N/A'}</p>
        ${order.paymentMethod ? `<p><strong>Payment Method:</strong> ${order.paymentMethod}</p>` : ''}
        ${order.receiptNo ? `<p><strong>Receipt No:</strong> ${order.receiptNo}</p>` : ''}
        ${order.processedBy ? `<p><strong>Processed By:</strong> ${order.processedBy}</p>` : ''}
        ${order.comment ? `<p><strong>Comment:</strong> ${order.comment}</p>` : ''}
    `);
}

function payForOrder(orderId) {
    const orders = JSON.parse(localStorage.getItem('orders')) || [];
    const portalOrders = JSON.parse(localStorage.getItem('customer-portal-orders')) || [];
    
    // Check in regular orders
    let order = orders.find(o => o.id == orderId || o.orderId == orderId);
    let isPortalOrder = false;
    
    // If not found, check in portal orders
    if (!order) {
        order = portalOrders.find(o => o.orderId == orderId);
        isPortalOrder = true;
    }
    
    if (!order) return;
    
    showModal(`
        <h2>Payment for Order ${order.orderId || `ORD-${order.id}`}</h2>
        <p><strong>Amount to Pay:</strong> $${order.amount?.toFixed(2) || '0.00'}</p>
        
        <div class="form-group">
            <label for="paymentMethod">Payment Method</label>
            <select id="paymentMethod" class="form-control">
                <option value="Cash">Cash</option>
                <option value="Credit Card">Credit Card</option>
                <option value="Debit Card">Debit Card</option>
                <option value="Insurance">Insurance</option>
            </select>
        </div>
        
        ${isPortalOrder ? `
            <div class="form-group">
                <label for="paymentComment">Comment for Cashier (Optional)</label>
                <textarea id="paymentComment" class="form-control" rows="2" placeholder="Add any special instructions for the cashier..."></textarea>
            </div>
        ` : ''}
        
        <div style="margin-top: 20px; display: flex; gap: 10px;">
            <button class="btn btn-primary" onclick="processPayment('${orderId}', ${isPortalOrder})">
                <i class="fas fa-check"></i> Confirm Payment
            </button>
            <button class="btn btn-secondary" onclick="closeModal()">
                Cancel
            </button>
        </div>
    `);
}

function processPayment(orderId, isPortalOrder) {
    let orders, order, orderIndex;
    
    if (isPortalOrder) {
        orders = JSON.parse(localStorage.getItem('customer-portal-orders')) || [];
        orderIndex = orders.findIndex(o => o.orderId == orderId);
    } else {
        orders = JSON.parse(localStorage.getItem('orders')) || [];
        orderIndex = orders.findIndex(o => o.id == orderId || o.orderId == orderId);
    }
    
    if (orderIndex === -1) return;
    
    const paymentMethod = document.getElementById('paymentMethod').value;
    
    // Update order status
    orders[orderIndex].status = 'Completed';
    orders[orderIndex].paymentMethod = paymentMethod;
    orders[orderIndex].processedBy = currentUser.email;
    
    // If it's a portal order, send to cashier
    if (isPortalOrder) {
        const paymentComment = document.getElementById('paymentComment').value;
        orders[orderIndex].comment = paymentComment;
        
        // Send to cashier pending orders
        const cashierOrders = JSON.parse(localStorage.getItem('cashier-pending-orders')) || [];
        cashierOrders.push({
            ...orders[orderIndex],
            receivedDate: new Date().toISOString()
        });
        localStorage.setItem('cashier-pending-orders', JSON.stringify(cashierOrders));
    }
    
    // Update medicine stock
    const medicines = JSON.parse(localStorage.getItem('medicines')) || [];
    orders[orderIndex].medicines.forEach(medName => {
        const medicine = medicines.find(m => m.name === medName);
        if (medicine && medicine.stock > 0) {
            medicine.stock -= 1;
            
            // Update status based on new stock
            if (medicine.stock === 0) {
                medicine.status = 'out-of-stock';
            } else if (medicine.stock < medicine.minStock) {
                medicine.status = 'low-stock';
            }
        }
    });
    
    // Save changes
    if (isPortalOrder) {
        localStorage.setItem('customer-portal-orders', JSON.stringify(orders));
    } else {
        localStorage.setItem('orders', JSON.stringify(orders));
    }
    localStorage.setItem('medicines', JSON.stringify(medicines));
    if (typeof notifyMedicinesUpdated === 'function') notifyMedicinesUpdated();
    if (typeof notifyMedicinesUpdated === 'function') notifyMedicinesUpdated();
    
    closeModal();
    showMessage('Payment processed successfully! Your order is now complete.', 'success');
    loadPage('orders');
}

function downloadReceipt(orderId) {
    const orders = JSON.parse(localStorage.getItem('orders')) || [];
    const portalOrders = JSON.parse(localStorage.getItem('customer-portal-orders')) || [];
    
    // Check in regular orders
    let order = orders.find(o => o.id == orderId || o.orderId == orderId);
    
    // If not found, check in portal orders
    if (!order) {
        order = portalOrders.find(o => o.orderId == orderId);
    }
    
    if (!order) return;
    
    const receiptContent = `
        <div style="font-family: Arial, sans-serif; white-space: pre-wrap;">
            <h2>PHARMACARE - RECEIPT</h2>
            <p><strong>Receipt No:</strong> ${order.receiptNo || 'N/A'}</p>
            <p><strong>Order ID:</strong> ${order.orderId || `ORD-${order.id}`}</p>
            <p><strong>Date:</strong> ${new Date(order.date).toLocaleDateString()} ${new Date(order.date).toLocaleTimeString()}</p>
            <hr />
            <p><strong>Customer:</strong> ${currentUser?.name || order.customer || 'N/A'}</p>
            <p><strong>Payment Method:</strong> ${order.paymentMethod || 'N/A'}</p>
            <h3>Medicines</h3>
            <ul>${(order.medicines || []).map(m => `<li>${m}</li>`).join('')}</ul>
            <p><strong>Total Amount:</strong> $${order.amount?.toFixed(2) || '0.00'}</p>
            <p><strong>Status:</strong> ${order.status}</p>
            ${order.comment ? `<p><strong>Comment:</strong> ${order.comment}</p>` : ''}
            <hr />
            <p>Thank you for your purchase!</p>
        </div>`;

    // Show receipt in a modal with Print and Download options
    const modalHtml = `
        <div style="max-width:700px;">
            ${receiptContent}
            <div style="margin-top: 1rem; display:flex; gap:10px; justify-content:flex-end;">
                <button class="btn btn-secondary" onclick="closeModal()">Close</button>
                <button class="btn btn-primary" onclick="(function(){
                    const w = window.open('', '_blank');
                    w.document.write('<html><head><title>Receipt</title></head><body>' + ${'`'}${receiptContent}${'`'} + '</body></html>');
                    w.document.close();
                    w.focus();
                    w.print();
                })()">Print</button>
                <button class="btn btn-outline" onclick="(function(){
                    const blob = new Blob([document.createElement('div').innerText = (new DOMParser().parseFromString(${JSON.stringify(receiptContent)}, 'text/html')).body.textContent || 'Receipt'], { type: 'text/plain' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `receipt-${order.orderId || `ORD-${order.id}`}.txt`;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    URL.revokeObjectURL(url);
                })()">Download</button>
            </div>
        </div>`;

    showModal(modalHtml);
}

// ============================================
// CASHIER FUNCTIONS (Updated for Portal Orders)
// ============================================

function loadCashierPage(page, container) {
    switch(page) {
        case 'dashboard':
            loadCashierDashboard(container);
            break;
        case 'pending-orders':
            loadCashierPendingOrders(container);
            break;
        case 'portal-orders':
            loadCashierPortalOrders(container);
            break;
        case 'transactions':
            loadCashierTransactions(container);
            break;
        case 'profile':
            loadProfile(container);
            break;
    }
}

function loadCashierDashboard(container) {
    const orders = JSON.parse(localStorage.getItem('orders')) || [];
    const portalOrders = JSON.parse(localStorage.getItem('cashier-pending-orders')) || [];
    const pendingOrders = orders.filter(o => o.status === 'Pending Payment');
    const completedOrders = orders.filter(o => o.status === 'Completed');
    
    // Calculate today's revenue
    const today = new Date().toDateString();
    const todayRevenue = completedOrders
        .filter(o => new Date(o.date).toDateString() === today)
        .reduce((sum, o) => sum + (o.amount || 0), 0);
    
    container.innerHTML = `
        <div class="stats-grid">
            <div class="stat-card">
                <h3>${pendingOrders.length}</h3>
                <p>Pending Payments</p>
            </div>
            <div class="stat-card">
                <h3>${portalOrders.length}</h3>
                <p>Portal Orders</p>
            </div>
            <div class="stat-card">
                <h3>$${todayRevenue.toFixed(2)}</h3>
                <p>Today's Revenue</p>
            </div>
            <div class="stat-card">
                <h3>${completedOrders.filter(o => new Date(o.date).toDateString() === today).length}</h3>
                <p>Today's Transactions</p>
            </div>
        </div>
        
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-top: 20px;">
            <div class="card">
                <div class="card-header">
                    <h3>Recent Pending Orders</h3>
                </div>
                ${pendingOrders.length > 0 ? `
                    <table class="table">
                        <thead>
                            <tr>
                                <th>Order ID</th>
                                <th>Amount</th>
                                <th>Date</th>
                                <th>Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${pendingOrders.slice(0, 3).map(o => `
                                <tr>
                                    <td>ORD-${o.id}</td>
                                    <td>$${o.amount?.toFixed(2) || '0.00'}</td>
                                    <td>${new Date(o.date).toLocaleDateString()}</td>
                                    <td>
                                        <button class="btn btn-primary btn-sm" onclick="processCashierPayment(${o.id})">
                                            <i class="fas fa-cash-register"></i> Process
                                        </button>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                ` : '<p style="text-align: center; padding: 20px;">No pending orders</p>'}
            </div>
            
            <div class="card">
                <div class="card-header">
                    <h3>Recent Portal Orders</h3>
                </div>
                ${portalOrders.length > 0 ? `
                    <table class="table">
                        <thead>
                            <tr>
                                <th>Order ID</th>
                                <th>Amount</th>
                                <th>Customer</th>
                                <th>Payment</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${portalOrders.slice(0, 3).map(o => `
                                <tr>
                                    <td>${o.orderId}</td>
                                    <td>$${o.amount?.toFixed(2) || '0.00'}</td>
                                    <td>${o.customer}</td>
                                    <td><span class="badge ${getStatusBadgeClass(o.status)}">${o.status}</span></td>
                                </tr>
                            `).reverse().join('')}
                        </tbody>
                    </table>
                ` : '<p style="text-align: center; padding: 20px;">No portal orders yet</p>'}
            </div>
        </div>
        
        <div class="card" style="margin-top: 20px;">
            <div class="card-header">
                <h3>Quick Actions</h3>
            </div>
            <div style="display: flex; gap: 15px;">
                <button class="btn btn-primary" onclick="loadPage('pending-orders')">
                    <i class="fas fa-cash-register"></i> Process Payments
                </button>
                <button class="btn btn-info" onclick="loadPage('portal-orders')">
                    <i class="fas fa-globe"></i> View Portal Orders
                </button>
                <button class="btn btn-secondary" onclick="loadPage('transactions')">
                    <i class="fas fa-history"></i> View All Transactions
                </button>
            </div>
        </div>
    `;
}

function loadCashierPortalOrders(container) {
    const portalOrders = JSON.parse(localStorage.getItem('cashier-pending-orders')) || [];
    
    container.innerHTML = `
        <div class="card">
            <h2>Portal Orders</h2>
            <p style="color: #666; margin-bottom: 20px;">Orders placed by customers through the Customer Portal</p>
            
            ${portalOrders.length > 0 ? `
                <div class="table-container">
                    <table class="table">
                        <thead>
                            <tr>
                                <th>Order ID</th>
                                <th>Customer</th>
                                <th>Medicines</th>
                                <th>Amount</th>
                                <th>Date</th>
                                <th>Payment Method</th>
                                <th>Comment</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${portalOrders.map(o => `
                                <tr>
                                    <td>${o.orderId}</td>
                                    <td>${o.customer}</td>
                                    <td>${Array.isArray(o.medicines) ? o.medicines.join(', ') : o.medicines || 'N/A'}</td>
                                    <td>$${o.amount?.toFixed(2) || '0.00'}</td>
                                    <td>${new Date(o.date).toLocaleDateString()}</td>
                                    <td>${o.paymentMethod || 'N/A'}</td>
                                    <td>${o.comment || 'No comment'}</td>
                                    <td>
                                        ${o.status === 'Completed' ? `
                                            <span class="badge badge-success">Completed</span>
                                        ` : `
                                            <button class="btn btn-primary btn-sm" onclick="confirmPortalOrder('${o.orderId}')">
                                                <i class="fas fa-check"></i> Confirm
                                            </button>
                                            <button class="btn btn-secondary btn-sm" onclick="viewPortalOrder('${o.orderId}')">
                                                <i class="fas fa-eye"></i> View
                                            </button>
                                        `}
                                    </td>
                                </tr>
                            `).reverse().join('')}
                        </tbody>
                    </table>
                </div>
            ` : '<p style="text-align: center; padding: 30px;">No portal orders found</p>'}
        </div>
    `;
}

function viewPortalOrder(orderId) {
    const portalOrders = JSON.parse(localStorage.getItem('cashier-pending-orders')) || [];
    const order = portalOrders.find(o => o.orderId === orderId);
    
    if (!order) return;
    
    showModal(`
        <h2>Portal Order Details</h2>
        <p><strong>Order ID:</strong> ${order.orderId}</p>
        <p><strong>Customer:</strong> ${order.customer}</p>
        <p><strong>Date:</strong> ${new Date(order.date).toLocaleDateString()}</p>
        <p><strong>Status:</strong> <span class="badge ${getStatusBadgeClass(order.status)}">${order.status}</span></p>
        <p><strong>Amount:</strong> $${order.amount?.toFixed(2) || '0.00'}</p>
        <p><strong>Payment Method:</strong> ${order.paymentMethod || 'N/A'}</p>
        ${order.comment ? `<p><strong>Customer Comment:</strong> ${order.comment}</p>` : ''}
        
        <h3 style="margin-top: 20px;">Medicines</h3>
        <ul>
            ${Array.isArray(order.medicines) ? order.medicines.map(med => `<li>${med}</li>`).join('') : '<li>N/A</li>'}
        </ul>
        
        ${order.status !== 'Completed' ? `
            <div style="margin-top: 20px;">
                <button class="btn btn-success" onclick="confirmPortalOrder('${orderId}')">
                    <i class="fas fa-check-circle"></i> Mark as Completed
                </button>
            </div>
        ` : ''}
    `);
}

function confirmPortalOrder(orderId) {
    const portalOrders = JSON.parse(localStorage.getItem('cashier-pending-orders')) || [];
    const orderIndex = portalOrders.findIndex(o => o.orderId === orderId);
    
    if (orderIndex === -1) return;
    
    // Update the portal order status
    portalOrders[orderIndex].status = 'Completed';
    portalOrders[orderIndex].confirmedBy = currentUser.email;
    portalOrders[orderIndex].confirmationDate = new Date().toISOString();
    // Generate a receipt number and attach
    try {
        const receiptNo = `RC-${String(Date.now()).slice(-8)}`;
        portalOrders[orderIndex].receiptNo = receiptNo;
        portalOrders[orderIndex].processedBy = currentUser.email;
    } catch (e) { console.warn('Failed to generate receipt no', e); }
    
    // Update customer's portal orders
    const customerPortalOrders = JSON.parse(localStorage.getItem('customer-portal-orders')) || [];
    const customerOrderIndex = customerPortalOrders.findIndex(o => o.orderId === orderId);
    
    if (customerOrderIndex !== -1) {
        customerPortalOrders[customerOrderIndex].status = 'Completed';
        customerPortalOrders[customerOrderIndex].confirmedBy = currentUser.email;
        customerPortalOrders[customerOrderIndex].confirmationDate = new Date().toISOString();
        // Propagate receipt info to the customer's order record so they can see/download it
        if (portalOrders[orderIndex] && portalOrders[orderIndex].receiptNo) {
            customerPortalOrders[customerOrderIndex].receiptNo = portalOrders[orderIndex].receiptNo;
            customerPortalOrders[customerOrderIndex].processedBy = portalOrders[orderIndex].processedBy || currentUser.email;
        }
        localStorage.setItem('customer-portal-orders', JSON.stringify(customerPortalOrders));
    }

    // Also attach receipt to demo-user record if present (so their personal Orders view shows it)
    try {
        const custEmail = customerPortalOrders[customerOrderIndex]?.customer || portalOrders[orderIndex]?.customer || portalOrders[orderIndex]?.customerEmail;
        if (custEmail) {
            const users = JSON.parse(localStorage.getItem('demo-users') || '[]');
            const uidx = users.findIndex(u => u.email === custEmail || u.username === custEmail);
            if (uidx !== -1) {
                if (!users[uidx].orders) users[uidx].orders = [];
                // find matching order in user's list and update, else push
                const uordIdx = users[uidx].orders.findIndex(o => o.orderId === portalOrders[orderIndex].orderId || o.id === portalOrders[orderIndex].id);
                if (uordIdx !== -1) {
                    users[uidx].orders[uordIdx].status = 'Completed';
                    users[uidx].orders[uordIdx].receiptNo = portalOrders[orderIndex].receiptNo;
                    users[uidx].orders[uordIdx].processedBy = portalOrders[orderIndex].processedBy || currentUser.email;
                } else {
                    users[uidx].orders.push({ ...portalOrders[orderIndex] });
                }
                localStorage.setItem('demo-users', JSON.stringify(users));
                // Update current user storage if it matches
                const cur = JSON.parse(localStorage.getItem('user') || '{}');
                if (cur && (cur.email === custEmail || cur.username === custEmail)) {
                    localStorage.setItem('user', JSON.stringify(users[uidx]));
                }
            }
        }
    } catch (e) { console.error('Failed to attach receipt to demo-user', e); }

    // Signal to other tabs (customer) that an order was confirmed so they can show receipt
    try {
        const signal = {
            orderId: portalOrders[orderIndex].orderId || portalOrders[orderIndex].id,
            receiptNo: portalOrders[orderIndex].receiptNo,
            customer: customerPortalOrders[customerOrderIndex]?.customer || portalOrders[orderIndex]?.customer || portalOrders[orderIndex]?.customerEmail || '',
            ts: Date.now()
        };
        localStorage.setItem('last_confirmed_order', JSON.stringify(signal));
    } catch (e) { /* ignore */ }
    
    // Update medicine stock
    const medicines = JSON.parse(localStorage.getItem('medicines')) || [];
    portalOrders[orderIndex].medicines.forEach(medName => {
        const medicine = medicines.find(m => m.name === medName);
        if (medicine && medicine.stock > 0) {
            medicine.stock -= 1;
            
            // Update status
            if (medicine.stock === 0) {
                medicine.status = 'out-of-stock';
            } else if (medicine.stock < medicine.minStock) {
                medicine.status = 'low-stock';
            }
        }
    });
    
    localStorage.setItem('cashier-pending-orders', JSON.stringify(portalOrders));
    localStorage.setItem('medicines', JSON.stringify(medicines));
    if (typeof notifyMedicinesUpdated === 'function') notifyMedicinesUpdated();
    
    showMessage(`Order ${orderId} confirmed as completed!`, 'success');
    loadPage('portal-orders');
}

// [The rest of the functions remain the same as in your original script...
// including: loadPharmacistPage, loadManagerPage, loadSupplierPage, 
// and all their associated functions]
// I'll keep the existing code for these functions as they are working correctly

// ============================================
// COMMON FUNCTIONS (Updated)
// ============================================

function getStatusBadgeClass(status) {
    if (!status) return 'badge-primary';
    
    const statusLower = status.toLowerCase();
    
    if (statusLower.includes('pending') || statusLower.includes('ordered')) {
        return 'badge-warning';
    } else if (statusLower.includes('completed') || statusLower.includes('delivered') || 
               statusLower.includes('approved') || statusLower.includes('verified') ||
               statusLower.includes('in-stock')) {
        return 'badge-success';
    } else if (statusLower.includes('rejected') || statusLower.includes('cancelled') ||
               statusLower.includes('out-of-stock')) {
        return 'badge-danger';
    } else if (statusLower.includes('processing') || statusLower.includes('in transit') ||
               statusLower.includes('low-stock')) {
        return 'badge-primary';
    } else {
        return 'badge-secondary';
    }
}

function showModal(content) {
    const modalContainer = document.getElementById('modal-container');
    modalContainer.innerHTML = `
        <div class="modal-overlay">
            <div class="modal-content">
                <button class="modal-close" onclick="closeModal()">&times;</button>
                ${content}
            </div>
        </div>
    `;
}

function closeModal() {
    const modalContainer = document.getElementById('modal-container');
    modalContainer.innerHTML = '';
}

function showMessage(message, type) {
    if (typeof type === 'undefined') type = 'info';
    const messageDiv = document.createElement('div');
    messageDiv.className = 'message message-' + type;
    messageDiv.textContent = message;
    var bgColor = (getComputedStyle(document.documentElement).getPropertyValue('--primary') || '#2b8cff').trim();
    messageDiv.style.cssText = 'position: fixed; top: 20px; right: 20px; padding: 15px 20px; background: ' + bgColor + '; color: white; border-radius: 5px; z-index: 1000; box-shadow: 0 4px 6px rgba(0,0,0,0.1); animation: slideIn 0.3s ease;';

    document.body.appendChild(messageDiv);

    setTimeout(function(){ if (messageDiv.parentNode) messageDiv.remove(); }, 3000);
}

// Initialize the application
initApp();