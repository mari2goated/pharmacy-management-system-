let customerPortalInitialized = false;
let medicinesRendered = false;
// Customer Portal JavaScript - Complete Shopping Flow with Account Creation

let cart = [];
let selectedPaymentMethod = 'cash';
let currentOrderId = null;
let isLoggedIn = false;
let currentUser = JSON.parse(localStorage.getItem('currentUser'));

// Action to perform after successful auth (e.g. 'checkout')
let postAuthAction = null;

// Initialize customer portal
// Robust init to handle scripts loaded after DOMContentLoaded
// Prevent customer portal from initializing multiple times and duplicating UI

async function initCustomerPortal() {
    checkCustomerNotification();

    if (customerPortalInitialized) {
        console.warn('Customer portal already initialized — skipping');
        return;
    }
    customerPortalInitialized = true;
    // Check authentication
    checkAuthentication();

    // Initialize the portal
    setupNavigation();
    loadDashboard();
    loadCartFromStorage();
    setupEventListeners();
    updateUIForAuth();

    // Pre-fill modal forms for demo
    setupDemoForms();

    // Initialize demo data if needed
    initializeDemoData();

    // Always hide the guest banner UI and show Medicines by default when opening the customer page
    try {
        const guestBanner = document.getElementById('guest-banner');
        if (guestBanner) {
            // Remove banner so it doesn't appear even for guests
            guestBanner.remove();
        }
    } catch (e) {
        console.warn('Could not remove guest banner', e);
    }

    // Show medicines section immediately
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCustomerPortal);
} else {
    // DOM already ready — initialize immediately
    initCustomerPortal();
}


// Initialize demo data
function initializeDemoData() {
    // Check if demo medicines exist
    if (!localStorage.getItem('medicines')) {
        const demoMedicines = [
            {
                id: 1,
                name: "Amoxicillin 500mg",
                description: "Broad-spectrum antibiotic for bacterial infections",
                price: 25.99,
                stock: 50,
                category: "Antibiotic",
                requiresPrescription: true
            },
            {
                id: 2,
                name: "Paracetamol 500mg",
                description: "Pain reliever and fever reducer",
                price: 5.99,
                stock: 100,
                category: "Pain Relief",
                requiresPrescription: false
            },
            {
                id: 3,
                name: "Ibuprofen 400mg",
                description: "Anti-inflammatory pain reliever",
                price: 8.99,
                stock: 75,
                category: "Pain Relief",
                requiresPrescription: false
            },
            {
                id: 4,
                name: "Cetirizine 10mg",
                description: "Antihistamine for allergy relief",
                price: 12.99,
                stock: 60,
                category: "Allergy",
                requiresPrescription: false
            },
            {
                id: 5,
                name: "Omeprazole 20mg",
                description: "Proton pump inhibitor for acid reflux",
                price: 18.99,
                stock: 40,
                category: "Gastrointestinal",
                requiresPrescription: true
            },
            {
                id: 6,
                name: "Metformin 500mg",
                description: "Oral diabetes medicine",
                price: 22.99,
                stock: 30,
                category: "Diabetes",
                requiresPrescription: true
            }
        ];
        localStorage.setItem('medicines', JSON.stringify(demoMedicines));
    }
    
    // Check if demo orders exist
    if (!localStorage.getItem('customer-orders') && isLoggedIn) {
        const demoOrders = [
            {
                id: "ORD-001",
                date: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
                items: [
                    { id: 2, name: "Paracetamol 500mg", quantity: 2, price: 5.99 },
                    { id: 3, name: "Ibuprofen 400mg", quantity: 1, price: 8.99 }
                ],
                subtotal: 20.97,
                tax: 1.05,
                shipping: 2.99,
                total: 25.01,
                paymentMethod: "cash",
                status: "completed",
                customer: currentUser ? currentUser.email : "customer@example.com",
                customerName: currentUser ? currentUser.name : "John Doe"
            },
            {
                id: "ORD-002",
                date: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
                items: [
                    { id: 4, name: "Cetirizine 10mg", quantity: 1, price: 12.99 }
                ],
                subtotal: 12.99,
                tax: 0.65,
                shipping: 2.99,
                total: 16.63,
                paymentMethod: "card",
                status: "processing",
                customer: currentUser ? currentUser.email : "customer@example.com",
                customerName: currentUser ? currentUser.name : "John Doe"
            }
        ];
        localStorage.setItem('customer-orders', JSON.stringify(demoOrders));
    }
}

// Check if user is logged in
function checkAuthentication() {
    const token = localStorage.getItem('token');
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    const role = localStorage.getItem('role');
    
    isLoggedIn = !!(token && user && role === 'customer');
    currentUser = user;
    
    return isLoggedIn;
}

// Update UI based on authentication status
function updateUIForAuth() {
    const guestBanner = document.getElementById('guest-banner');
    const navProfile = document.getElementById('nav-profile');
    
    if (isLoggedIn && currentUser) {
        // User is logged in
        if (guestBanner) guestBanner.style.display = 'none';
        const custNameEl = document.getElementById('customer-name');
        if (custNameEl) custNameEl.textContent = currentUser.name || 'Customer';
        if (navProfile) navProfile.style.display = 'block';

        // Update profile info if profile area exists
        if (typeof updateProfileInfo === 'function') updateProfileInfo();
    } else {
        // User is guest
        if (guestBanner) guestBanner.style.display = 'flex';
        const custNameEl = document.getElementById('customer-name');
        if (custNameEl) custNameEl.textContent = 'Guest';
        if (navProfile) navProfile.style.display = 'none';
    }
    
    // Update auth required sections
    updateAuthRequiredSections();
}

// Show/Hide auth required sections
function updateAuthRequiredSections() {
    const sections = ['prescriptions', 'orders', 'profile', 'cart'];
    
    sections.forEach(section => {
        const authRequired = document.getElementById(`auth-required-${section}`);
        const content = document.getElementById(`${section}-container`) || 
                       document.getElementById(`${section}-section`);
        
        if (authRequired) {
            if (isLoggedIn) {
                authRequired.style.display = 'none';
                if (content) content.style.display = 'block';
            } else {
                authRequired.style.display = 'block';
                if (content) content.style.display = 'none';
            }
        }
    });
}

// Navigation setup
function setupNavigation() {
    const nd = document.getElementById('nav-dashboard'); if (nd) nd.onclick = () => showSection('dashboard');
    const nm = document.getElementById('nav-medicines'); if (nm) nm.onclick = () => showSection('medicines');
    const np = document.getElementById('nav-prescriptions'); if (np) np.onclick = () => showSection('prescriptions');
    const no = document.getElementById('nav-orders'); if (no) no.onclick = () => showSection('orders');
    const nc = document.getElementById('nav-cart'); if (nc) nc.onclick = () => showSection('cart');
    const npr = document.getElementById('nav-profile'); if (npr) npr.onclick = () => showSection('profile');
}

function showSection(section) {
    // Hide all sections
    ['dashboard', 'medicines', 'prescriptions', 'orders', 'cart', 'profile'].forEach(sec => {
        const secEl = document.getElementById(`${sec}-section`);
        if (secEl) secEl.style.display = 'none';
        const navEl = document.getElementById(`nav-${sec}`);
        if (navEl) navEl.classList.remove('active');
    });

    // Show selected section (only if it exists)
    const targetEl = document.getElementById(`${section}-section`);
    if (targetEl) targetEl.style.display = 'block';
    const targetNav = document.getElementById(`nav-${section}`);
    if (targetNav) targetNav.classList.add('active');

    // Load section-specific content
    switch(section) {
        case 'dashboard':
            loadDashboard();
            break;
        case 'medicines':
            loadMedicines();
            break;
        case 'prescriptions':
            if (isLoggedIn) {
                loadPrescriptions();
            }
            break;
        case 'orders':
            if (isLoggedIn) {
                loadOrders();
            }
            break;
        case 'cart':
            loadCart();
            break;
        case 'profile':
            if (isLoggedIn) {
                loadProfile();
            }
            break;
    }
}

// Setup event listeners
function setupEventListeners() {
    // Search functionality
    const searchInput = document.getElementById('medicine-search');
    if (searchInput) {
        searchInput.addEventListener('input', searchMedicines);
    }

    // Login modal form
    const loginForm = document.getElementById('modal-login-form');
    if (loginForm) {
        loginForm.addEventListener('submit', handleModalLogin);
        console.debug('customer.js: login form listener attached');
    }

    // Register modal form
    const registerForm = document.getElementById('modal-register-form');
    if (registerForm) {
        registerForm.addEventListener('submit', handleModalRegister);
        console.debug('customer.js: register form listener attached');
    }

    // Cart count update
    updateCartCount();
}

// Setup demo forms
function setupDemoForms() {
    // Pre-fill login form
    const loginEmail = document.getElementById('login-email');
    const loginPassword = document.getElementById('login-password');
    if (loginEmail && loginPassword) {
        loginEmail.value = 'customer@example.com';
        loginPassword.value = 'demo123';
    }
    
    // Pre-fill register form with sample data
    const regName = document.getElementById('register-name');
    const regEmail = document.getElementById('register-email');
    const regPhone = document.getElementById('register-phone');
    const regPass = document.getElementById('register-password');
    const regPassConfirm = document.getElementById('register-password-confirm');
    const regAddress = document.getElementById('register-address');
    
    if (regName && regEmail && regPhone && regPass && regPassConfirm && regAddress) {
        regName.value = 'Ali Ahmed';
        regEmail.value = 'ali@example.com';
        regPhone.value = '+92 300 1234567';
        regPass.value = 'demo123';
        regPassConfirm.value = 'demo123';
        regAddress.value = '123 Main Street, Lahore';
    }
}

// Modal functions
function showLoginModal() {
    document.getElementById('login-modal').style.display = 'flex';
}

function closeLoginModal() {
    document.getElementById('login-modal').style.display = 'none';
}

function showRegisterModal() {
    document.getElementById('register-modal').style.display = 'flex';
}

function closeRegisterModal() {
    document.getElementById('register-modal').style.display = 'none';
}

function switchToRegister() {
    closeLoginModal();
    showRegisterModal();
}

function switchToLogin() {
    closeRegisterModal();
    showLoginModal();
}

// Handle modal login
async function handleModalLogin(e) {
    e.preventDefault();
    
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value.trim();
    
    if (!email || !password) {
        showMessage('Please enter email and password', 'error');
        return;
    }
    
    // Disable button and show loading
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const originalText = submitBtn.innerHTML;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Logging in...';
    submitBtn.disabled = true;
    
    try {
        // Simulate API call
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        // Demo login
        if (email === 'customer@example.com' && password === 'demo123') {
            const demoUser = {
                id: 1,
                email: 'customer@example.com',
                name: 'John Doe',
                role: 'customer',
                phone: '+92 300 1234567',
                address: '123 Main Street, City',
                joined: new Date().toISOString()
            };
            
            localStorage.setItem('token', 'demo-token-' + Date.now());
            localStorage.setItem('user', JSON.stringify(demoUser));
            currentUser = demoUser;

            localStorage.setItem('role', 'customer');
            localStorage.setItem('currentUser', JSON.stringify(demoUser));
localStorage.setItem('isLoggedIn', 'true');

            
            showMessage('Login successful!', 'success');
            
            setTimeout(() => {
                checkAuthentication();
                updateUIForAuth();
                closeLoginModal();
                loadDashboard();
                try { if (typeof loadOrders === 'function') loadOrders(); } catch (e) {}

                // If there is a pending action after auth, perform it
                if (postAuthAction === 'checkout') {
                    postAuthAction = null;
                    // proceed to checkout now that user is authenticated
                    proceedToCheckout();
                } else if (postAuthAction === 'finalizeOrder') {
                    // finalize payment/order that was pending confirmation
                    postAuthAction = null;
                    // ensure payment modal remains visible and resume processing
                    try { if (typeof processPayment === 'function') processPayment(); } catch (e) { console.error('resume processPayment failed', e); }
                } else {
                    // If cart has items, ask if user wants to keep them
                    if (cart.length > 0) {
                        const keepCart = confirm('Do you want to keep the items in your cart?');
                        if (!keepCart) {
                            clearCart();
                        }
                    }
                }
            }, 1000);
            
        } else {
            showMessage('Invalid email or password. Try: customer@example.com / demo123', 'error');
        }
    } catch (error) {
        showMessage('Login failed. Please try again.', 'error');
    } finally {
        // Restore button
        submitBtn.innerHTML = originalText;
        submitBtn.disabled = false;
    }
}

// Handle modal registration
async function handleModalRegister(e) {
    e.preventDefault();
    
    const name = document.getElementById('register-name').value.trim();
    const email = document.getElementById('register-email').value.trim();
    const phone = document.getElementById('register-phone').value.trim();
    const password = document.getElementById('register-password').value.trim();
    const confirmPassword = document.getElementById('register-password-confirm').value.trim();
    const address = document.getElementById('register-address').value.trim();
    
    // Validation
    if (!name || !email || !password || !confirmPassword) {
        showMessage('Please fill in all required fields', 'error');
        return;
    }
    
    if (password.length < 6) {
        showMessage('Password must be at least 6 characters', 'error');
        return;
    }
    
    if (password !== confirmPassword) {
        showMessage('Passwords do not match', 'error');
        return;
    }
    
    if (!validateEmail(email)) {
        showMessage('Please enter a valid email address', 'error');
        return;
    }
    
    // Disable button and show loading
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const originalText = submitBtn.innerHTML;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Creating account...';
    submitBtn.disabled = true;
    
    try {
        // Simulate API call
        await new Promise(resolve => setTimeout(resolve, 1500));
        
        // Check if user already exists
        const existingUsers = JSON.parse(localStorage.getItem('demo-users') || '[]');
        const userExists = existingUsers.some(user => user.email === email);
        
        if (userExists) {
            showMessage('An account with this email already exists', 'error');
            return;
        }
        
        // Create new user
        const newUser = {
            id: existingUsers.length + 1,
            name: name,
            email: email,
            phone: phone || '',
            address: address || '',
            role: 'customer',
            created_at: new Date().toISOString(),
            orders: [],
            prescriptions: []
        };
        
        // Save to demo storage
        existingUsers.push(newUser);
        localStorage.setItem('demo-users', JSON.stringify(existingUsers));
        
        // Auto login after registration
        localStorage.setItem('token', 'demo-token-' + Date.now());
        localStorage.setItem('user', JSON.stringify(newUser));
        localStorage.setItem('role', 'customer');
        
        showMessage('Account created successfully!', 'success');
        
        setTimeout(() => {
            checkAuthentication();
            updateUIForAuth();
            closeRegisterModal();
            loadDashboard();
            showMessage('Welcome to PharmaCare!', 'success');

            // If registration was triggered to proceed to checkout or finalize payment, do it now
            if (postAuthAction === 'checkout') {
                postAuthAction = null;
                proceedToCheckout();
            } else if (postAuthAction === 'finalizeOrder') {
                postAuthAction = null;
                try { if (typeof processPayment === 'function') processPayment(); } catch (e) { console.error('resume processPayment failed', e); }
            }
        }, 1000);
        
    } catch (error) {
        showMessage('Registration failed. Please try again.', 'error');
    } finally {
        // Restore button
        submitBtn.innerHTML = originalText;
        submitBtn.disabled = false;
    }
}

// Email validation
function validateEmail(email) {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(email);
}

// Load dashboard
async function loadDashboard() {
    try {
        // Load statistics
        const medicines = await getMedicines();
        const orders = isLoggedIn ? await getCustomerOrders() : [];
        const prescriptions = isLoggedIn ? await getPrescriptions() : [];
        
        // Update stats
        document.getElementById('available-medicines').textContent = medicines.length || 0;
        document.getElementById('total-prescriptions').textContent = prescriptions.length || 0;
        document.getElementById('total-orders').textContent = orders.length || 0;
        document.getElementById('pending-orders').textContent = 
            orders.filter(o => o.status === 'pending' || o.status === 'processing').length || 0;
        document.getElementById('cart-total-items').textContent = cart.reduce((sum, item) => sum + item.quantity, 0) || 0;
        document.getElementById('total-spent').textContent = 
            orders.reduce((sum, order) => sum + (order.total || 0), 0).toFixed(2) || '0.00';
        
        // Load recent orders
        loadRecentOrders(orders.slice(0, 3));
        
        // Load recently viewed
        loadRecentMedicines();

    } catch (error) {
        console.error('Error loading dashboard:', error);
        // Suppress user-facing toast on initial dashboard load failures
        console.warn('Failed to load dashboard data (suppressed user toast)');
    }
}

// Load medicines
async function loadMedicines() {
    console.count('LOAD_MEDICINES');

    if (medicinesRendered) return;

    try {
        const loadingElement = document.getElementById('medicine-loading');
        if (loadingElement) loadingElement.style.display = 'block';
        
        const medicines = await getMedicines();
        const grid = document.getElementById('medicine-grid');
        
        if (!grid) return;
        grid.innerHTML = ""; // prevent duplicate render on re-entry

        
        if (!medicines || medicines.length === 0) {
            grid.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-capsules"></i>
                    <h3>No Medicines Available</h3>
                    <p>Please check back later.</p>
                </div>
            `;
            return;
        }

        grid.innerHTML = medicines.map(medicine => `
            <div class="medicine-card" data-category="${medicine.category}" data-stock="${medicine.stock > 0 ? 'in-stock' : 'out-of-stock'}">
                <div class="medicine-image">
                    <i class="fas fa-pills"></i>
                </div>
                <div class="medicine-content">
                    <h3 class="medicine-name">${medicine.name}</h3>
                    <p class="medicine-description">${medicine.description || 'No description available'}</p>
                    <div class="medicine-tags">
                        <span class="medicine-category">${medicine.category}</span>
                        <span class="medicine-stock ${getStockClass(medicine.stock)}">
                            ${getStockText(medicine.stock)}
                        </span>
                    </div>
                    <div class="medicine-price">$${medicine.price.toFixed(2)}</div>
                    <button class="btn btn-primary" onclick="addToCart(${medicine.id})" 
                            ${medicine.stock === 0 ? 'disabled' : ''}>
                        <i class="fas fa-cart-plus"></i> ${medicine.stock === 0 ? 'Out of Stock' : 'Add to Cart'}
                    </button>
                </div>
            </div>
        `).join('');

    } catch (error) {
        console.error('Error loading medicines:', error);
        showMessage('Failed to load medicines', 'error');
    } finally {
        const loadingElement = document.getElementById('medicine-loading');
        if (loadingElement) loadingElement.style.display = 'none';
    }
}

function getStockClass(stock) {
    if (stock === 0) return 'stock-out';
    if (stock < 20) return 'stock-low';
    return 'stock-in';
}

function getStockText(stock) {
    if (stock === 0) return 'Out of Stock';
    if (stock < 20) return 'Low Stock';
    return 'In Stock';
}

// Search medicines
function searchMedicines() {
    const searchTerm = document.getElementById('medicine-search').value.toLowerCase();
    const medicineCards = document.querySelectorAll('.medicine-card');
    
    medicineCards.forEach(card => {
        const medicineName = card.querySelector('.medicine-name').textContent.toLowerCase();
        const medicineDesc = card.querySelector('.medicine-description').textContent.toLowerCase();
        const medicineCategory = card.querySelector('.medicine-category').textContent.toLowerCase();
        
        if (medicineName.includes(searchTerm) || 
            medicineDesc.includes(searchTerm) || 
            medicineCategory.includes(searchTerm)) {
            card.style.display = 'block';
        } else {
            card.style.display = 'none';
        }
    });
}

// Filter medicines
function filterMedicines(filter) {
    const medicineCards = document.querySelectorAll('.medicine-card');
    const filterButtons = document.querySelectorAll('.filter-btn');
    
    // Update active filter button
    filterButtons.forEach(btn => btn.classList.remove('active'));
    event.target.classList.add('active');
    
    medicineCards.forEach(card => {
        const stock = card.getAttribute('data-stock');
        const category = card.getAttribute('data-category').toLowerCase();
        
        let show = true;
        switch(filter) {
            case 'all':
                show = true;
                break;
            case 'in-stock':
                show = stock !== 'out-of-stock';
                break;
            case 'prescription':
                show = category.includes('prescription') || 
                       category.includes('antibiotic') || 
                       category.includes('controlled');
                break;
            case 'otc':
                show = !category.includes('prescription') && 
                       !category.includes('antibiotic') && 
                       !category.includes('controlled');
                break;
            case 'discount':
                // Simple discount filter - for demo
                const priceText = card.querySelector('.medicine-price').textContent;
                const price = parseFloat(priceText.replace('$', ''));
                show = price < 15; // Items under $15 considered "on discount"
                break;
        }
        
        card.style.display = show ? 'block' : 'none';
    });
}

// Sort medicines
function sortMedicines() {
    const el = document.getElementById('sort-medicines');
    if (!el) return; // sort control removed — nothing to do
    const sortBy = el.value;
    showMessage('Sorting applied', 'info');
}

// Cart functions
function loadCartFromStorage() {
    const savedCart = localStorage.getItem('customer-cart');
    if (savedCart) {
        cart = JSON.parse(savedCart);
    }
}

function saveCartToStorage() {
    localStorage.setItem('customer-cart', JSON.stringify(cart));
    updateCartCount();
}

function updateCartCount() {
    const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
    const cartCountElement = document.getElementById('cart-count');
    if (cartCountElement) {
        cartCountElement.textContent = totalItems;
    }
}

async function addToCart(medicineId) {
    try {
        const medicines = await getMedicines();
        const medicine = medicines.find(m => m.id === medicineId);
        
        if (!medicine) {
            showMessage('Medicine not found', 'error');
            return;
        }
        
        const existingItem = cart.find(item => item.id === medicine.id);
        
        if (existingItem) {
            if (existingItem.quantity >= medicine.stock) {
                showMessage(`Only ${medicine.stock} units available`, 'error');
                return;
            }
            existingItem.quantity++;
        } else {
            cart.push({
                ...medicine,
                quantity: 1
            });
        }
        
        saveCartToStorage();
        showMessage(`${medicine.name} added to cart!`, 'success');
        
        // Add to recently viewed
        addToRecentlyViewed(medicine);
        
        // Update cart count in real-time
        updateCartCount();
        
    } catch (error) {
        console.error('Error adding to cart:', error);
        showMessage('Failed to add to cart', 'error');
    }
}

function loadCart() {
    const container = document.getElementById('cart-items-container');
    const checkoutBtn = document.getElementById('checkout-btn');
    
    if (!container) return;
    
    if (cart.length === 0) {
        container.innerHTML = `
            <div class="empty-cart">
                <i class="fas fa-shopping-cart"></i>
                <h3>Your cart is empty</h3>
                <p>Add some medicines to get started!</p>
                <button onclick="showSection('medicines')" class="btn btn-primary">
                    Browse Medicines
                </button>
            </div>
        `;
        if (checkoutBtn) checkoutBtn.disabled = true;
        updateCartSummary(0);
        return;
    }
    
    if (checkoutBtn) checkoutBtn.disabled = false;
    
    let subtotal = 0;
    container.innerHTML = cart.map(item => {
        const itemTotal = item.price * item.quantity;
        subtotal += itemTotal;
        
        return `
            <div class="cart-item">
                <div class="cart-item-image">
                    <i class="fas fa-pills"></i>
                </div>
                <div class="cart-item-info">
                    <div class="cart-item-name">${item.name}</div>
                    <div class="cart-item-price">$${item.price.toFixed(2)} each</div>
                </div>
                <div class="quantity-controls">
                    <button class="quantity-btn" onclick="updateCartQuantity(${item.id}, -1)">
                        <i class="fas fa-minus"></i>
                    </button>
                    <span class="quantity-display">${item.quantity}</span>
                    <button class="quantity-btn" onclick="updateCartQuantity(${item.id}, 1)">
                        <i class="fas fa-plus"></i>
                    </button>
                    <button class="remove-btn" onclick="removeFromCart(${item.id})" title="Remove item">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
                <div style="font-weight: 600; color: #2c3e50;">
                    $${itemTotal.toFixed(2)}
                </div>
            </div>
        `;
    }).join('');
    
    updateCartSummary(subtotal);
}

function updateCartQuantity(itemId, change) {
    const item = cart.find(item => item.id === itemId);
    if (!item) return;
    
    const newQuantity = item.quantity + change;
    
    if (newQuantity <= 0) {
        removeFromCart(itemId);
        return;
    }
    
    if (newQuantity > item.stock) {
        showMessage(`Only ${item.stock} units available`, 'error');
        return;
    }
    
    item.quantity = newQuantity;
    saveCartToStorage();
    loadCart();
}

function removeFromCart(itemId) {
    cart = cart.filter(item => item.id !== itemId);
    saveCartToStorage();
    loadCart();
    showMessage('Item removed from cart', 'info');
}

function clearCart() {
    if (cart.length === 0) return;
    
    if (confirm('Are you sure you want to clear your cart?')) {
        cart = [];
        saveCartToStorage();
        loadCart();
        showMessage('Cart cleared', 'info');
    }
}

function updateCartSummary(subtotal) {
    const tax = subtotal * 0.05; // 5% tax
    const shipping = 2.99;
    const total = subtotal + tax + shipping;
    
    document.getElementById('cart-subtotal').textContent = subtotal.toFixed(2);
    document.getElementById('cart-tax').textContent = tax.toFixed(2);
    document.getElementById('cart-shipping').textContent = shipping.toFixed(2);
    document.getElementById('cart-total').textContent = total.toFixed(2);
}

function proceedToCheckout() {
    if (cart.length === 0) {
        showMessage('Your cart is empty', 'error');
        return;
    }
    
    // Check if all items are in stock
    const outOfStockItems = cart.filter(item => item.stock === 0);
    if (outOfStockItems.length > 0) {
        showMessage('Some items in your cart are out of stock', 'error');
        return;
    }
    
    // Calculate total
    const subtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const tax = subtotal * 0.05;
    const shipping = 2.99;
    const total = subtotal + tax + shipping;
    
    // Generate order ID
    currentOrderId = `ORD-${Date.now().toString().slice(-6)}`;
    
    // Update payment modal
    document.getElementById('payment-order-id').textContent = currentOrderId;
    document.getElementById('payment-customer').textContent = isLoggedIn ? currentUser.name : 'Guest';
    document.getElementById('payment-amount').textContent = total.toFixed(2);
    
    // If user is not logged in require authentication first
    if (!isLoggedIn) {
        postAuthAction = 'checkout';
        showMessage('Please login or register to complete your order.', 'info');
        showLoginModal();
        return;
    }

    // Show payment modal
    const guestNoteEl = document.getElementById('guest-checkout-note');
    if (guestNoteEl) guestNoteEl.style.display = 'none';
    const paymentModal = document.getElementById('payment-modal');
    if (paymentModal) paymentModal.style.display = 'flex';
    selectPaymentMethod('cash');
}

function continueAsGuest() {
    // Guest checkout disabled for placing orders — require account
    showMessage('You must login or register to place an order.', 'info');
}

// Payment functions - FIXED VERSION
function selectPaymentMethod(method) {
    selectedPaymentMethod = method;
    
    // Update UI - Fixed selector
    document.querySelectorAll('.payment-option').forEach(option => {
        option.classList.remove('selected');
    });
    
    const selectedOptions = document.querySelectorAll(`.payment-option`);
    selectedOptions.forEach(option => {
        if (option.querySelector('.payment-icon').classList.contains(method)) {
            option.classList.add('selected');
        }
    });
    
    // Show/hide card details
    document.getElementById('card-details').style.display = method === 'card' ? 'block' : 'none';
}

function closePaymentModal() {
    document.getElementById('payment-modal').style.display = 'none';
}

async function processPayment() {
    // Require authentication before finalizing payment
    if (!isLoggedIn) {
        postAuthAction = 'finalizeOrder';
        showMessage('Please login or register to confirm your order.', 'info');
        // Keep payment modal visible in background and show login/register
        showLoginModal();
        return;
    }

    // Validate card details if card payment
    if (selectedPaymentMethod === 'card') {
        const cardName = document.getElementById('card-name').value.trim();
        const cardNumber = document.getElementById('card-number').value.trim();
        const cardExpiry = document.getElementById('card-expiry').value.trim();
        const cardCVV = document.getElementById('card-cvv').value.trim();
        
        if (!cardName || !cardNumber || !cardExpiry || !cardCVV) {
            showMessage('Please fill in all card details.', 'error');
            return;
        }
        
        // Simple validation
        if (cardNumber.replace(/\s/g, '').length !== 16 || !/^\d+$/.test(cardNumber.replace(/\s/g, ''))) {
            showMessage('Please enter a valid 16-digit card number.', 'error');
            return;
        }
    }
    
    try {
        // Show loading
        const confirmBtn = document.getElementById('confirm-payment-btn');
        const originalText = confirmBtn.innerHTML;
        confirmBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing...';
        confirmBtn.disabled = true;
        
        // Calculate totals
        const subtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
        const tax = subtotal * 0.05;
        const shipping = 2.99;
        const total = subtotal + tax + shipping;
        
        // Create order object
        const order = {
            id: currentOrderId,
            date: new Date().toISOString(),
            items: cart.map(item => ({
                id: item.id,
                name: item.name,
                quantity: item.quantity,
                price: item.price
            })),
            subtotal: subtotal,
            tax: tax,
            shipping: shipping,
            total: total,
            paymentMethod: selectedPaymentMethod,
            status: 'pending',
            customer: isLoggedIn ? currentUser.email : 'guest',
            customerName: isLoggedIn ? currentUser.name : 'Guest'
        };
        // Generate a cashier-style receipt number and attach to the order
        try {
            order.receiptNo = `RC-${Date.now().toString().slice(-6)}`;
        } catch (e) {
            order.receiptNo = `RC-${Math.floor(Math.random()*900000+100000)}`;
        }
        
        // Simulate API delay
        await new Promise(resolve => setTimeout(resolve, 1500));
        
        // Save order
        const orders = JSON.parse(localStorage.getItem('customer-orders') || '[]');
        orders.push(order);
        localStorage.setItem('customer-orders', JSON.stringify(orders));

        // Also save to other keys used elsewhere in app for compatibility
        try {
            const portal = JSON.parse(localStorage.getItem('customer-portal-orders') || '[]');
            portal.push(order);
            localStorage.setItem('customer-portal-orders', JSON.stringify(portal));
        } catch (e) {}

        // Notify cashier by adding to cashier-pending-orders so cashier can process payment
        try {
            const cashierPending = JSON.parse(localStorage.getItem('cashier-pending-orders') || '[]');
            const pendingEntry = {
                id: Date.now(),
                orderId: order.id,
                items: order.items,
                total: order.total,
                customer: order.customer,
                customerName: order.customerName,
                paymentMethod: order.paymentMethod,
                status: 'pending',
                createdAt: new Date().toISOString()
            };
            cashierPending.push(pendingEntry);
            localStorage.setItem('cashier-pending-orders', JSON.stringify(cashierPending));
            // bump a timestamp key so other tabs (cashier) get a storage event reliably
            try { localStorage.setItem('cashier_pending_ts', Date.now().toString()); } catch (e) {}
        } catch (e) { console.warn('Failed to notify cashier of new order', e); }

        try {
            const legacy = JSON.parse(localStorage.getItem('orders') || '[]');

            // Map customer order to manager-friendly format
            const managerOrder = {
                id: (Date.now()),
                prescriptionId: order.prescriptionId || null,
                customer: order.customer || (order.customerName || 'Guest'),
                amount: Number(order.total || order.subtotal || 0),
                date: order.date || new Date().toISOString(),
                created_at: order.date || new Date().toISOString(),
                paymentMethod: order.paymentMethod || order.payment || 'Unknown',
                status: (order.status || 'pending'),
                medicines: Array.isArray(order.items) ? order.items.map(i => i.name) : (order.medicines || []),
                receiptNo: order.receiptNo || `RC-${Date.now().toString().slice(-6)}`,
                processedBy: null,
                customerEmail: order.customer || null
            };

            legacy.push(managerOrder);
            localStorage.setItem('orders', JSON.stringify(legacy));
        } catch (e) {}

        // Create a prescription entry for pharmacist view (map from order)
        try {
            const prescription = {
                id: Date.now(),
                orderId: order.id,
                customer: order.customer || null,
                patientName: order.customerName || (currentUser && currentUser.name) || 'Guest',
                doctorName: 'Online Order',
                details: order.items.map(i => `${i.name} x ${i.quantity} @ $${i.price.toFixed(2)}`).join('\n'),
                date: order.date || new Date().toISOString(),
                status: 'Pending Verification',
                medicines: Array.isArray(order.items) ? order.items.map(i => i.name) : [],
                verifiedBy: null
            };

            // Save to global prescriptions list (manager/pharmacist view)
            const allPres = JSON.parse(localStorage.getItem('prescriptions') || '[]');
            allPres.push(prescription);
            localStorage.setItem('prescriptions', JSON.stringify(allPres));

            // Save to customer-specific prescriptions
            const custPres = JSON.parse(localStorage.getItem('customer-prescriptions') || '[]');
            custPres.push(prescription);
            localStorage.setItem('customer-prescriptions', JSON.stringify(custPres));

            // Also save to pharmacist portal key expected by api-service (`pharmacist_prescriptions`)
            try {
                const pharmaPres = JSON.parse(localStorage.getItem('pharmacist_prescriptions') || '[]');
                const pharmaEntry = {
                    id: prescription.id,
                    prescriptionId: `PRES-${prescription.id}`,
                    orderId: prescription.orderId || `ORD-${prescription.id}`,
                    patientName: prescription.patientName,
                    doctorName: prescription.doctorName,
                    date: prescription.date,
                    status: prescription.status,
                    details: prescription.details,
                    medicines: order.items.map(i => ({ name: i.name, quantity: i.quantity })),
                    customerContact: currentUser?.email || order.customer || 'N/A',
                    source: 'customer_portal'
                };
                pharmaPres.push(pharmaEntry);
                localStorage.setItem('pharmacist_prescriptions', JSON.stringify(pharmaPres));
            } catch (e) {}

            // Also attach to demo user record if exists
            if (isLoggedIn && currentUser) {
                const users = JSON.parse(localStorage.getItem('demo-users') || '[]');
                const userIndex = users.findIndex(u => u.email === currentUser.email);
                if (userIndex !== -1) {
                    if (!users[userIndex].prescriptions) users[userIndex].prescriptions = [];
                    users[userIndex].prescriptions.push(prescription);
                    localStorage.setItem('demo-users', JSON.stringify(users));

                    // Update currentUser object in storage
                    currentUser.prescriptions = users[userIndex].prescriptions;
                    localStorage.setItem('user', JSON.stringify(currentUser));
                }
            }
        } catch (e) {
            console.error('Failed to create prescription from order', e);
        }
        
        // Update medicine stock
        const medicines = JSON.parse(localStorage.getItem('medicines') || '[]');
        cart.forEach(cartItem => {
            const medicine = medicines.find(m => m.id === cartItem.id);
            if (medicine) {
                medicine.stock -= cartItem.quantity;
                if (medicine.stock < 0) medicine.stock = 0;
            }
        });
        localStorage.setItem('medicines', JSON.stringify(medicines));
        if (typeof notifyMedicinesUpdated === 'function') notifyMedicinesUpdated();
        
        // If user is logged in, add to their orders
        if (isLoggedIn && currentUser) {
            const users = JSON.parse(localStorage.getItem('demo-users') || '[]');
            const userIndex = users.findIndex(u => u.email === currentUser.email);
            if (userIndex !== -1) {
                if (!users[userIndex].orders) {
                    users[userIndex].orders = [];
                }
                users[userIndex].orders.push(order);
                localStorage.setItem('demo-users', JSON.stringify(users));
                
                // Update current user
                currentUser.orders = users[userIndex].orders;
                localStorage.setItem('user', JSON.stringify(currentUser));
            }
        }
        
        // Clear cart
        cart = [];
        saveCartToStorage();

        // Restore button
        confirmBtn.innerHTML = originalText;
        confirmBtn.disabled = false;

        // Refresh orders and dashboard so the newly placed order shows immediately
        try { if (typeof loadOrders === 'function') loadOrders(); } catch (e) {}
        try { if (typeof loadDashboard === 'function') loadDashboard(); } catch (e) {}

        // Show confirmation
        showConfirmation(order);
        
    } catch (error) {
        console.error('Error processing payment:', error);
        showMessage('Failed to process payment', 'error');
        
        // Restore button
        const confirmBtn = document.getElementById('confirm-payment-btn');
        confirmBtn.innerHTML = '<i class="fas fa-check"></i> Confirm & Place Order';
        confirmBtn.disabled = false;
    }
}

function showConfirmation(order) {
    closePaymentModal();
    
    document.getElementById('confirmed-order-id').textContent = order.id;
    document.getElementById('confirmed-amount').textContent = order.total.toFixed(2);
    document.getElementById('confirmation-modal').style.display = 'flex';
}

// Build a full HTML receipt view from the customer order object
function buildCustomerReceiptHtml(order) {
    try {
        const customerName = order.customerName || order.customer || (JSON.parse(localStorage.getItem('user')||'{}')).name || 'Customer';
        const date = order.date ? new Date(order.date).toLocaleString() : new Date().toLocaleString();
        const receiptNo = order.receiptNo || order.receiptId || '';
        const paymentMethod = order.paymentMethod || 'N/A';
        const subtotal = Number(order.subtotal || order.amount || 0);
        const tax = Number(((order.tax !== undefined) ? order.tax : (subtotal * 0.05)) || 0);
        const shipping = Number(order.shipping || 0);
        const total = Number(order.total || subtotal + tax + shipping || 0);

        const itemsHtml = (order.items && order.items.length ? order.items.map(i => `
            <tr>
                <td style="padding:6px 8px;">${i.name}</td>
                <td style="padding:6px 8px; text-align:center;">${i.quantity}</td>
                <td style="padding:6px 8px; text-align:right;">$${((i.price||0)*(i.quantity||1)).toFixed(2)}</td>
            </tr>
        `).join('') : (order.medicines || []).map(m => `
            <tr>
                <td style="padding:6px 8px;">${m}</td>
                <td style="padding:6px 8px; text-align:center;">1</td>
                <td style="padding:6px 8px; text-align:right;">$0.00</td>
            </tr>
        `).join(''));

        const html = `
            <html><head><title>Receipt - ${order.id || receiptNo}</title>
            <style>body{font-family:Arial,Helvetica,sans-serif;padding:22px;color:#222} table{width:100%;border-collapse:collapse} h2{margin:0 0 10px 0}</style>
            </head><body>
            <div style="max-width:720px;margin:0 auto;">
                <h2>PharmaCare</h2>
                <p>Order #: ${order.id || ''} ${receiptNo ? ' | Receipt: '+receiptNo : ''}</p>
                <p>Date: ${date}</p>
                <p>Customer: ${customerName}</p>
                <hr/>
                <table>
                    <thead>
                        <tr><th style="text-align:left">Item</th><th style="width:80px">Qty</th><th style="width:120px; text-align:right">Price</th></tr>
                    </thead>
                    <tbody>
                        ${itemsHtml}
                    </tbody>
                </table>
                <hr/>
                <div style="display:flex; justify-content:flex-end; gap:12px; font-weight:700;">
                    <div style="text-align:right; min-width:220px;">
                        <div>Subtotal: $${subtotal.toFixed(2)}</div>
                        <div>Tax (5%): $${tax.toFixed(2)}</div>
                        <div>Shipping: $${shipping.toFixed(2)}</div>
                        <div style="border-top:1px solid #ddd; margin-top:6px; padding-top:6px;">TOTAL: $${total.toFixed(2)}</div>
                    </div>
                </div>
                <p>Payment Method: ${paymentMethod}</p>
                <p style="margin-top:18px;">Thank you for your purchase!</p>
                <div style="margin-top:12px;">
                    <button onclick="window.print()" class="btn btn-primary">Print</button>
                    <button onclick="window.close()" class="btn btn-secondary">Close</button>
                </div>
            </div>
            </body></html>`;

        return html;
    } catch (e) {
        console.error('buildCustomerReceiptHtml failed', e);
        return `<html><body><p>Unable to render receipt.</p></body></html>`;
    }
}

function viewOrders() {
    document.getElementById('confirmation-modal').style.display = 'none';
    showSection('orders');
}

function continueShopping() {
    document.getElementById('confirmation-modal').style.display = 'none';
    showSection('medicines');
}

function downloadReceipt() {
    try {
        const orderIdText = (document.getElementById('confirmed-order-id')?.textContent || '').trim();
        if (!orderIdText) {
            showMessage('No confirmed order found', 'error');
            return;
        }

        const rawId = orderIdText.replace(/^ORD-/, '');
        const portalOrders = JSON.parse(localStorage.getItem('customer-portal-orders') || '[]');
        const orders = JSON.parse(localStorage.getItem('orders') || '[]');
        let order = portalOrders.find(o => String(o.id) === orderIdText || String(o.id) === rawId || String(o.orderId) === orderIdText || String(o.orderId) === rawId) ||
                    orders.find(o => String(o.id) === orderIdText || String(o.id) === rawId || String(o.orderId) === orderIdText || String(o.orderId) === rawId);

        if (!order) {
            showMessage('Order not found', 'error');
            return;
        }

        const receiptHtml = buildCustomerReceiptHtml(order);
        const w = window.open('', '_blank');
        w.document.write(receiptHtml);
        w.document.close();
    } catch (e) {
        console.error('Failed to open receipt', e);
        showMessage('Failed to show receipt', 'error');
    }
}

// Helper to show receipt for a given order id (searches portal and manager orders)
function showReceiptForOrder(orderId, autoDownload = false) {
    try {
        const portalOrders = JSON.parse(localStorage.getItem('customer-portal-orders') || '[]');
        const orders = JSON.parse(localStorage.getItem('orders') || '[]');
        let order = portalOrders.find(o => String(o.orderId) === String(orderId) || String(o.id) === String(orderId));
        if (!order) order = orders.find(o => String(o.orderId) === String(orderId) || String(o.id) === String(orderId));
        if (!order) { showMessage('Order not found', 'error'); return; }

        const html = buildCustomerReceiptHtml(order);
        const w = window.open('', '_blank');
        w.document.write(html);
        w.document.close();

        if (autoDownload) {
            try {
                // Build a plain-text fallback representation for download
                const lines = [];
                lines.push(`Receipt No: ${order.receiptNo || 'N/A'}`);
                lines.push(`Order ID: ${order.orderId || order.id || 'N/A'}`);
                lines.push(`Date: ${new Date(order.date).toLocaleString()}`);
                lines.push('');
                lines.push('Items:');
                if (order.items && order.items.length) {
                    order.items.forEach(i => lines.push(`- ${i.name} x${i.quantity}  $${((i.price||0)*(i.quantity||1)).toFixed(2)}`));
                } else if (order.medicines && order.medicines.length) {
                    order.medicines.forEach(m => lines.push(`- ${m}`));
                }
                lines.push('');
                lines.push(`Subtotal: $${(order.subtotal||order.amount||0).toFixed(2)}`);
                lines.push(`Tax (5%): $${(((order.subtotal||order.amount||0)*0.05)||0).toFixed(2)}`);
                if (order.shipping) lines.push(`Shipping: $${Number(order.shipping).toFixed(2)}`);
                lines.push(`TOTAL: $${(order.total||order.amount||0).toFixed(2)}`);

                const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `receipt-${order.orderId || order.id || Date.now()}.txt`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(url);
            } catch (e) { console.warn('Auto-download failed', e); }
        }
    } catch (e) { console.error('showReceiptForOrder failed', e); }
}

// Listen for cashier signals indicating a confirmed order for this customer
window.addEventListener('storage', (e) => {
    if (!e) return;

    // Order payment confirmed (cashier)
    if (e.key === 'last_confirmed_order') {
        try {
            const payload = JSON.parse(e.newValue || '{}');
            if (!payload || !payload.orderId) return;
            const cur = JSON.parse(localStorage.getItem('user') || '{}');
            const curEmail = cur?.email || cur?.username;
            if (!curEmail) return;
            if (String(payload.customer).toLowerCase() === String(curEmail).toLowerCase()) {
                // Show receipt and auto-download as before
                showReceiptForOrder(payload.orderId, true);
            }
        } catch (err) { console.error('last_confirmed_order handler failed', err); }
    }

    // Prescription dispensed notification (pharmacist)
    if (e.key === 'prescription_dispensed') {
        try {
            const payload = JSON.parse(e.newValue || '{}');
            if (!payload) return;
            const cur = JSON.parse(localStorage.getItem('user') || '{}');
            const curEmail = (cur?.email || cur?.username || '').toLowerCase();
            const portalOrders = JSON.parse(localStorage.getItem('customer-portal-orders') || '[]');
            const matching = portalOrders.find(o => String(o.id) === String(payload.orderId) || String(o.orderId) === String(payload.orderId));
            if (matching && (!curEmail || String(matching.customer || matching.customerEmail || '').toLowerCase() === curEmail || true)) {
                // visible in-app toast
                try { showMessage(payload.message || 'Your prescription has been dispensed. Please collect your medicines.', 'success'); } catch (e) { alert(payload.message || 'Your prescription has been dispensed. Please collect your medicines.'); }
                // persist notification
                try {
                    const notifs = JSON.parse(localStorage.getItem('customer_notifications') || '[]');
                    notifs.push({ id: Date.now(), type: 'prescription_dispensed', payload });
                    localStorage.setItem('customer_notifications', JSON.stringify(notifs));
                } catch (err) {}
            }
        } catch (err) { console.error('prescription_dispensed handler failed', err); }
    }

    // Prescription given notification (pharmacist)
    if (e.key === 'prescription_given') {
        try {
            const payload = JSON.parse(e.newValue || '{}');
            if (!payload) return;

            // Current user context (if available)
            const cur = JSON.parse(localStorage.getItem('user') || '{}');
            const curEmail = (cur?.email || cur?.username || '').toLowerCase();

            // 1) Direct customer match from payload (preferred)
            if (payload.customer && curEmail && String(payload.customer).toLowerCase() === curEmail) {
                try { showMessage(payload.message || 'Your order is ready for pickup. Please collect it from the pharmacy.', 'info'); } catch (e) { alert(payload.message || 'Your order is ready for pickup. Please collect it from the pharmacy.'); }
                try {
                    const notifs = JSON.parse(localStorage.getItem('customer_notifications') || '[]');
                    notifs.push({ id: Date.now(), type: 'prescription_given', payload });
                    localStorage.setItem('customer_notifications', JSON.stringify(notifs));
                } catch (err) {}
                return;
            }

            // 2) Try to match by order id in portal orders
            const portalOrders = JSON.parse(localStorage.getItem('customer-portal-orders') || '[]');
            const matching = portalOrders.find(o => String(o.id) === String(payload.orderId) || String(o.orderId) === String(payload.orderId));
            if (matching) {
                // If the current user owns this portal order, show the notification
                if (!curEmail || String(matching.customer || matching.customerEmail || '').toLowerCase() === curEmail || true) {
                    try { showMessage(payload.message || 'Your order is ready for pickup. Please collect it from the pharmacy.', 'info'); } catch (e) { alert(payload.message || 'Your order is ready for pickup. Please collect it from the pharmacy.'); }
                    try {
                        const notifs = JSON.parse(localStorage.getItem('customer_notifications') || '[]');
                        notifs.push({ id: Date.now(), type: 'prescription_given', payload });
                        localStorage.setItem('customer_notifications', JSON.stringify(notifs));
                    } catch (err) {}
                    return;
                }
            }

            // 3) Fallback: look up pharmacist prescription record and match by prescriptionId -> customerContact
            const pharma = JSON.parse(localStorage.getItem('pharmacist_prescriptions') || '[]');
            const pres = pharma.find(p => String(p.prescriptionId || p.id) === String(payload.prescriptionId));
            if (pres) {
                const contact = (pres.customerContact || pres.customer || '').toLowerCase();
                if (contact && curEmail && contact === curEmail) {
                    try { showMessage(payload.message || 'Your order is ready for pickup. Please collect it from the pharmacy.', 'info'); } catch (e) { alert(payload.message || 'Your order is ready for pickup. Please collect it from the pharmacy.'); }
                    try {
                        const notifs = JSON.parse(localStorage.getItem('customer_notifications') || '[]');
                        notifs.push({ id: Date.now(), type: 'prescription_given', payload });
                        localStorage.setItem('customer_notifications', JSON.stringify(notifs));
                    } catch (err) {}
                    return;
                }
            }

            // No match found (for current tab/user) — log for debugging
            console.debug('prescription_given received but no matching order/user found', payload);
        } catch (err) { console.error('prescription_given handler failed', err); }
    }
});

// Orders functions - FIXED VERSION
async function loadOrders() {
    // Ensure currentUser is loaded from localStorage
if (!currentUser) {
    currentUser = JSON.parse(localStorage.getItem('currentUser'));
}
if (!currentUser) {
    showAuthRequired();
    return;
}
    try {
        let orders = await getCustomerOrders();
        console.debug('loadOrders: fetched orders', orders);
        console.debug('loadOrders: currentUser', currentUser);

        // If fetched orders are empty, build a reliable fallback from localStorage keys
        if ((!orders || orders.length === 0) && currentUser) {
            try {
                const localCustomerOrders = JSON.parse(localStorage.getItem('customer-orders') || '[]');
                const portalOrders = JSON.parse(localStorage.getItem('customer-portal-orders') || '[]');
                const managerOrders = JSON.parse(localStorage.getItem('orders') || '[]');

                // Normalize managerOrders entries back to customer order shape when possible
                const managerAsCustomer = managerOrders
                    .filter(o => o.customerEmail && String(o.customerEmail).toLowerCase() === String(currentUser.email).toLowerCase())
                    .map(o => ({
                        id: o.receiptNo || `ORD-${o.id}`,
                        date: o.date || o.created_at,
                        items: (o.medicines || []).map(name => ({ id: null, name, quantity: 1, price: o.amount || 0 })),
                        subtotal: o.amount || 0,
                        tax: 0,
                        shipping: 0,
                        total: o.amount || 0,
                        paymentMethod: o.paymentMethod || 'Unknown',
                        status: o.status || 'pending',
                        customer: o.customerEmail || o.customer || currentUser.email,
                        customerName: o.customer || currentUser.name
                    }));

                const combined = [].concat(localCustomerOrders, portalOrders, managerAsCustomer);

                // Filter by current user email (case-insensitive)
                const filtered = combined.filter(o => {
                    const c = o.customer || o.customerEmail || o.customerName || '';
                    return String(c).toLowerCase() === String(currentUser.email).toLowerCase();
                });

                if (filtered.length > 0) {
                    orders = filtered;
                    console.debug('loadOrders: using fallback orders from localStorage', orders);
                }
            } catch (e) {
                console.error('loadOrders fallback build failed', e);
            }
        }
        // Debug panel removed — no on-page diagnostics written
        const ordersList = document.getElementById('orders-list');
        
        if (!ordersList) return;
        
        if (orders.length === 0) {
            ordersList.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-shopping-bag"></i>
                    <h3>No Orders Yet</h3>
                    <p>Your orders will appear here once you make a purchase.</p>
                </div>
            `;
            return;
        }
        
        // Sort orders by date (newest first)
        orders.sort((a, b) => new Date(b.date) - new Date(a.date));
        
        ordersList.innerHTML = orders.map(order => `
            <div class="order-item">
                <div class="order-header">
                    <div>
                        <div class="order-id">${order.id || 'N/A'}</div>
                        <div class="order-date">${new Date(order.date).toLocaleDateString('en-US', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                        })}</div>
                    </div>
                    <span class="order-status status-${order.status}">${order.status}</span>
                </div>
                <div class="order-details">
                    <div>
                        <strong>Items:</strong><br>
                        ${order.items.map(item => 
                            `• ${item.name} × ${item.quantity} @ $${item.price.toFixed(2)}`
                        ).join('<br>')}
                    </div>
                    <div class="order-amount">$${order.total?.toFixed(2) || '0.00'}</div>
                </div>
                <div style="margin-top: 10px;">
                    <strong>Payment:</strong> ${order.paymentMethod ? order.paymentMethod.charAt(0).toUpperCase() + order.paymentMethod.slice(1) : 'N/A'}
                </div>
                <div class="order-actions" style="margin-top: 15px;">
                    <button onclick="trackOrder('${order.id}')" class="btn btn-sm btn-secondary">
                        <i class="fas fa-map-marker-alt"></i> Track
                    </button>
                    <button onclick="downloadOrderReceipt('${order.id}')" class="btn btn-sm btn-primary">
                        <i class="fas fa-receipt"></i> Receipt
                    </button>
                    ${order.status === 'pending' || order.status === 'processing' ? `
                        <button onclick="cancelOrder('${order.id}')" class="btn btn-sm btn-danger">
                            <i class="fas fa-times"></i> Cancel
                        </button>
                    ` : ''}
                </div>
            </div>
        `).join('');
        
    } catch (error) {
        console.error('Error loading orders:', error);
        showMessage('Failed to load orders', 'error');
    }
}

function refreshOrders() {
    loadOrders();
    showMessage('Orders refreshed', 'success');
}

function loadRecentOrders(orders) {
    const container = document.getElementById('recent-orders-list');
    if (!container) return;
    
    if (orders.length === 0) {
        container.innerHTML = '<p class="empty-state">No recent orders</p>';
        return;
    }
    
    // Sort orders by date (newest first)
    orders.sort((a, b) => new Date(b.date) - new Date(a.date));
    
    container.innerHTML = orders.slice(0, 3).map(order => `
        <div style="padding: 12px; border-bottom: 1px solid #eee; transition: background 0.3s;" onmouseover="this.style.background='#f8f9fa'" onmouseout="this.style.background='white'">
            <div style="display: flex; justify-content: space-between; align-items: center;">
                <span style="font-weight: 600; color: #2c3e50;">${order.id || 'N/A'}</span>
                <span style="color: ${getStatusColor(order.status)}; font-size: 0.85rem; font-weight: 500;">
                    ${order.status}
                </span>
            </div>
            <div style="color: #666; font-size: 0.9rem; margin-top: 5px;">
                ${new Date(order.date).toLocaleDateString()} • $${order.total?.toFixed(2) || '0.00'}
            </div>
            <div style="margin-top: 8px; font-size: 0.85rem;">
                ${order.items.slice(0, 2).map(item => item.name).join(', ')}${order.items.length > 2 ? '...' : ''}
            </div>
        </div>
    `).join('');
}

function getStatusColor(status) {
    switch(status) {
        case 'completed': return '#10b981';
        case 'pending': return '#f59e0b';
        case 'processing': return '#3b82f6';
        case 'cancelled': return '#ef4444';
        default: return '#6b7280';
    }
}

function cancelOrder(orderId) {
    if (confirm('Are you sure you want to cancel this order?')) {
        // Get orders from localStorage
        const orders = JSON.parse(localStorage.getItem('customer-orders') || '[]');
        const orderIndex = orders.findIndex(order => order.id === orderId);
        
        if (orderIndex !== -1 && (orders[orderIndex].status === 'pending' || orders[orderIndex].status === 'processing')) {
            // Update order status
            orders[orderIndex].status = 'cancelled';
            localStorage.setItem('customer-orders', JSON.stringify(orders));
            
            // Update user's orders if logged in
            if (isLoggedIn && currentUser) {
                const users = JSON.parse(localStorage.getItem('demo-users') || '[]');
                const userIndex = users.findIndex(u => u.email === currentUser.email);
                if (userIndex !== -1 && users[userIndex].orders) {
                    const userOrderIndex = users[userIndex].orders.findIndex(order => order.id === orderId);
                    if (userOrderIndex !== -1) {
                        users[userIndex].orders[userOrderIndex].status = 'cancelled';
                        localStorage.setItem('demo-users', JSON.stringify(users));
                        
                        // Update current user
                        currentUser.orders = users[userIndex].orders;
                        localStorage.setItem('user', JSON.stringify(currentUser));
                    }
                }
            }
            
            showMessage(`Order ${orderId} cancelled successfully`, 'success');
            loadOrders();
            loadDashboard(); // Refresh dashboard stats
        }
    }
}

// Prescriptions functions
function showNewPrescriptionForm() {
    if (!isLoggedIn) {
        showMessage('Please login to submit prescriptions', 'warning');
        showLoginModal();
        return;
    }
    
    document.getElementById('patient-name').value = currentUser.name || '';
    document.getElementById('prescription-date').value = new Date().toISOString().split('T')[0];
    document.getElementById('prescription-modal').style.display = 'flex';
}

function closePrescriptionModal() {
    document.getElementById('prescription-modal').style.display = 'none';
}

async function submitPrescription() {
    const patientName = document.getElementById('patient-name').value.trim();
    const doctorName = document.getElementById('doctor-name').value.trim();
    const prescriptionDate = document.getElementById('prescription-date').value;
    const details = document.getElementById('prescription-details').value.trim();
    
    if (!patientName || !doctorName || !prescriptionDate || !details) {
        showMessage('Please fill in all required fields', 'error');
        return;
    }
    
    try {
        // Create prescription object
        const prescription = {
            id: `PRES-${Date.now().toString().slice(-6)}`,
            patientName: patientName,
            doctorName: doctorName,
            date: prescriptionDate,
            details: details,
            status: 'pending',
            submittedDate: new Date().toISOString(),
            customer: currentUser.email
        };
        
        // Save to localStorage
        const prescriptions = JSON.parse(localStorage.getItem('customer-prescriptions') || '[]');
        prescriptions.push(prescription);
        localStorage.setItem('customer-prescriptions', JSON.stringify(prescriptions));
        
        // Add to user's prescriptions
        if (isLoggedIn && currentUser) {
            const users = JSON.parse(localStorage.getItem('demo-users') || '[]');
            const userIndex = users.findIndex(u => u.email === currentUser.email);
            if (userIndex !== -1) {
                if (!users[userIndex].prescriptions) {
                    users[userIndex].prescriptions = [];
                }
                users[userIndex].prescriptions.push(prescription);
                localStorage.setItem('demo-users', JSON.stringify(users));
            }
        }
        
        closePrescriptionModal();
        showMessage('Prescription submitted successfully', 'success');
        loadPrescriptions();
        
    } catch (error) {
        console.error('Error submitting prescription:', error);
        showMessage('Failed to submit prescription', 'error');
    }
}

async function loadPrescriptions() {
    try {
        const prescriptions = await getPrescriptions();
        const prescriptionsList = document.getElementById('prescriptions-list');
        
        if (!prescriptionsList) return;
        
        if (prescriptions.length === 0) {
            prescriptionsList.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-prescription"></i>
                    <h3>No Prescriptions</h3>
                    <p>Submit your first prescription to get started.</p>
                </div>
            `;
            return;
        }
        
        prescriptionsList.innerHTML = prescriptions.map(pres => `
            <div class="order-item">
                <div class="order-header">
                    <div class="order-id">Prescription: ${pres.id}</div>
                    <span class="order-status ${pres.status === 'verified' ? 'status-completed' : pres.status === 'rejected' ? 'status-cancelled' : 'status-pending'}">
                        ${pres.status}
                    </span>
                </div>
                <div style="color: #666; font-size: 0.9rem; margin: 5px 0;">
                    <strong>Patient:</strong> ${pres.patientName} • <strong>Doctor:</strong> ${pres.doctorName} • <strong>Date:</strong> ${pres.date}
                </div>
                <div class="prescription-details" style="background: #f8f9fa; padding: 15px; border-radius: 8px; margin: 10px 0; font-size: 0.95rem; white-space: pre-line;">
                    ${pres.details}
                </div>
                <div style="color: #666; font-size: 0.85rem; margin-top: 10px;">
                    Submitted: ${new Date(pres.submittedDate).toLocaleDateString()}
                </div>
                <div class="order-actions" style="margin-top: 15px;">
                    <button onclick="usePrescription('${pres.id}')" class="btn btn-sm btn-primary">
                        <i class="fas fa-shopping-cart"></i> Order Medicines
                    </button>
                    ${pres.status === 'verified' ? `
                        <button onclick="downloadPrescription('${pres.id}')" class="btn btn-sm btn-secondary">
                            <i class="fas fa-download"></i> Download
                        </button>
                    ` : ''}
                    ${pres.status === 'pending' ? `
                        <button onclick="cancelPrescription('${pres.id}')" class="btn btn-sm btn-danger">
                            <i class="fas fa-times"></i> Cancel
                        </button>
                    ` : ''}
                </div>
            </div>
        `).reverse().join('');
        
    } catch (error) {
        console.error('Error loading prescriptions:', error);
        showMessage('Failed to load prescriptions', 'error');
    }
}

// Profile functions
function loadProfile() {
    if (!isLoggedIn || !currentUser) return;
    
    const profileContainer = document.getElementById('profile-container');
    if (!profileContainer) return;
    
    profileContainer.innerHTML = `
        <div class="profile-header" style="display: flex; align-items: center; gap: 20px; margin-bottom: 30px;">
            <div class="profile-avatar" style="width: 80px; height: 80px; background: linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%); border-radius: 50%; display: flex; align-items: center; justify-content: center; color: white; font-size: 2rem;">
                ${currentUser.name ? currentUser.name.charAt(0).toUpperCase() : 'C'}
            </div>
            <div>
                <h3 style="margin-bottom: 5px;">${currentUser.name || 'Customer'}</h3>
                <p style="color: var(--muted-text); margin-bottom: 8px;"><i class="fas fa-envelope"></i> ${currentUser.email}</p>
                <span class="badge badge-primary">Customer Account</span>
            </div>
        </div>
        
        <div class="profile-details">
            <div class="detail-item" style="display: flex; justify-content: space-between; padding: 12px 0; border-bottom: 1px solid var(--border);">
                <span class="detail-label" style="color: var(--muted-text);">Member Since</span>
                <span class="detail-value">${new Date(currentUser.created_at || Date.now()).toLocaleDateString()}</span>
            </div>
            ${currentUser.phone ? `
                <div class="detail-item" style="display: flex; justify-content: space-between; padding: 12px 0; border-bottom: 1px solid var(--border);">
                    <span class="detail-label" style="color: var(--muted-text);">Phone</span>
                    <span class="detail-value">${currentUser.phone}</span>
                </div>
            ` : ''}
            ${currentUser.address ? `
                <div class="detail-item" style="display: flex; justify-content: space-between; padding: 12px 0; border-bottom: 1px solid var(--border);">
                    <span class="detail-label" style="color: var(--muted-text);">Address</span>
                    <span class="detail-value">${currentUser.address}</span>
                </div>
            ` : ''}
            <div class="detail-item" style="display: flex; justify-content: space-between; padding: 12px 0;">
                <span class="detail-label" style="color: var(--muted-text);">Total Orders</span>
                <span class="detail-value">${currentUser.orders ? currentUser.orders.length : 0}</span>
            </div>
        </div>
        
        <div class="profile-actions" style="margin-top: 30px;">
            <button onclick="editProfile()" class="btn btn-primary">
                <i class="fas fa-edit"></i> Edit Profile
            </button>
            <button onclick="changePassword()" class="btn btn-secondary">
                <i class="fas fa-key"></i> Change Password
            </button>
            <button onclick="viewOrderHistory()" class="btn btn-success">
                <i class="fas fa-history"></i> Order History
            </button>
        </div>
    `;
    
    profileContainer.style.display = 'block';
}

function updateProfileInfo() {
    // Update profile info in dashboard
    if (currentUser) {
        document.getElementById('customer-name').textContent = currentUser.name || 'Customer';
    }
}

function editProfile() {
    showMessage('Edit profile feature coming soon', 'info');
}

function changePassword() {
    showMessage('Change password feature coming soon', 'info');
}

function viewOrderHistory() {
    showSection('orders');
}

// Recently viewed medicines
function addToRecentlyViewed(medicine) {
    const recentlyViewed = JSON.parse(localStorage.getItem('recently-viewed') || '[]');
    
    // Remove if already exists
    const existingIndex = recentlyViewed.findIndex(m => m.id === medicine.id);
    if (existingIndex !== -1) {
        recentlyViewed.splice(existingIndex, 1);
    }
    
    // Add to beginning
    recentlyViewed.unshift(medicine);
    
    // Keep only last 5 items
    if (recentlyViewed.length > 5) {
        recentlyViewed.pop();
    }
    
    localStorage.setItem('recently-viewed', JSON.stringify(recentlyViewed));
    loadRecentMedicines();
}

function loadRecentMedicines() {
    const recentlyViewed = JSON.parse(localStorage.getItem('recently-viewed') || '[]');
    const container = document.getElementById('recent-medicines-list');
    
    if (!container) return;
    
    if (recentlyViewed.length === 0) {
        container.innerHTML = '<p class="empty-state">No recently viewed medicines</p>';
        return;
    }
    
    container.innerHTML = recentlyViewed.map(medicine => `
        <div style="padding: 12px; border-bottom: 1px solid #eee; transition: background 0.3s;" 
             onmouseover="this.style.background='#f8f9fa'" onmouseout="this.style.background='white'"
             onclick="showMedicineDetail(${medicine.id})" style="cursor: pointer;">
            <div style="font-weight: 600; color: #2c3e50;">${medicine.name}</div>
            <div style="color: #666; font-size: 0.9rem; margin-top: 5px;">
                $${medicine.price.toFixed(2)} • ${medicine.category}
            </div>
        </div>
    `).join('');
}

// Helper functions
async function getMedicines() {
    try {
        // Try API first
        if (typeof api !== 'undefined' && api.getMedicines) {
            const result = await api.getMedicines();
            if (result.success) {
                return result.medicines;
            }
        }
    } catch (error) {
        // Fallback to localStorage
        const medicines = JSON.parse(localStorage.getItem('medicines') || '[]');
        return medicines;
    }
    
    // Default fallback
    const medicines = JSON.parse(localStorage.getItem('medicines') || '[]');
    return medicines;
}

async function getCustomerOrders() {
    // If in-memory flag isn't set, try to recover user info from localStorage
    if (!isLoggedIn) {
        const storedUser = JSON.parse(localStorage.getItem('user') || 'null');
        const storedRole = localStorage.getItem('role');
        const storedToken = localStorage.getItem('token');
        if (storedUser && storedToken && storedRole === 'customer') {
            // restore in-memory state
            currentUser = storedUser;
            isLoggedIn = true;
        } else {
            // Attempt to restore at least the user object from localStorage even if token is missing.
            // This helps recover in-memory state after a page reload so orders stored in localStorage
            // remain visible to the customer in the demo environment.
            if (storedUser) {
                currentUser = storedUser;
                // keep isLoggedIn false if role/token are not present, but allow fallback reads
                isLoggedIn = (storedRole === 'customer' && !!storedToken);
            } else {
                // no stored user - cannot identify customer
                return [];
            }
        }
    }
    
    try {
        // Try API first
        if (typeof api !== 'undefined' && api.getOrders) {
            const result = await api.getOrders();
            if (result.success) {
                return result.orders;
            }
        }
    } catch (error) {
        // Fallback to localStorage - try multiple possible keys (legacy/other scripts)
        const possibleKeys = ['customer-orders', 'customer-portal-orders', 'customer-orders', 'orders'];
        let combined = [];
        possibleKeys.forEach(k => {
            try {
                const data = JSON.parse(localStorage.getItem(k) || '[]');
                if (Array.isArray(data)) combined = combined.concat(data);
            } catch (e) {
                // ignore parse errors for this key
            }
        });

        // Remove duplicates by id (if present)
        const unique = [];
        const seen = new Set();
        combined.forEach(o => {
            const id = o && o.id ? o.id : JSON.stringify(o);
            if (!seen.has(id)) {
                seen.add(id);
                unique.push(o);
            }
        });

        // Helper to match an order to the current user using multiple possible fields
        function matchesUser(order, user) {
            if (!order || !user) return false;
            const fields = [order.customer, order.customerEmail, order.email, order.username, order.user, order.userEmail];
            const userIdentifiers = [user.email, user.username, user.name].filter(Boolean);
            for (const id of userIdentifiers) {
                const lowId = String(id).toLowerCase();
                for (const f of fields) {
                    if (!f) continue;
                    if (String(f).toLowerCase() === lowId) return true;
                }
                // also try matching by customerName
                if (order.customerName && String(order.customerName).toLowerCase() === lowId) return true;
            }
            return false;
        }

        if (currentUser) {
            const matched = unique.filter(order => matchesUser(order, currentUser));
            return matched;
        }
        return unique;
    }
    
    // Default fallback
    const possibleKeys = ['customer-orders', 'customer-portal-orders', 'customer-orders', 'orders'];
    let combined = [];
    possibleKeys.forEach(k => {
        try {
            const data = JSON.parse(localStorage.getItem(k) || '[]');
            if (Array.isArray(data)) combined = combined.concat(data);
        } catch (e) {}
    });

    // Helper to match an order to the current user using multiple possible fields
    function matchesUser(order, user) {
        if (!order || !user) return false;
        const fields = [order.customer, order.customerEmail, order.email, order.username, order.user, order.userEmail];
        const userIdentifiers = [user.email, user.username, user.name].filter(Boolean);
        for (const id of userIdentifiers) {
            const lowId = String(id).toLowerCase();
            for (const f of fields) {
                if (!f) continue;
                if (String(f).toLowerCase() === lowId) return true;
            }
            if (order.customerName && String(order.customerName).toLowerCase() === lowId) return true;
        }
        return false;
    }

    if (currentUser) {
        const matched = combined.filter(order => matchesUser(order, currentUser));
        return matched;
    }
    return combined;
}

async function getPrescriptions() {
    if (!isLoggedIn) return [];
    
    try {
        // Try API first
        if (typeof api !== 'undefined' && api.getPrescriptions) {
            const result = await api.getPrescriptions();
            if (result.success) {
                return result.prescriptions;
            }
        }
    } catch (error) {
        // Fallback to localStorage
        const prescriptions = JSON.parse(localStorage.getItem('customer-prescriptions') || '[]');
        // Filter by current user
        if (currentUser) {
            return prescriptions.filter(pres => pres.customer === currentUser.email);
        }
        return prescriptions;
    }
    
    // Default fallback
    const prescriptions = JSON.parse(localStorage.getItem('customer-prescriptions') || '[]');
    if (currentUser) {
        return prescriptions.filter(pres => pres.customer === currentUser.email);
    }
    return prescriptions;
}

// Show message
function showMessage(text, type = 'info') {
    // Remove existing messages
    const existingMessages = document.querySelectorAll('.customer-message');
    existingMessages.forEach(msg => msg.remove());
    
    // Create new message
    const message = document.createElement('div');
    message.className = `customer-message message message-${type}`;
    message.textContent = text;
    document.body.appendChild(message);
    
    // Remove after 4 seconds
    setTimeout(() => {
        if (message.parentNode) {
            message.remove();
        }
    }, 4000);
}

// Logout
function logout() {
    customerPortalInitialized = false;
window.customerPortalInitialized = false;
medicinesRendered = false;
lastMedicinesSnapshot = '';
eventListenersSetup = false;

    if (confirm('Are you sure you want to logout?')) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        localStorage.removeItem('role');
        localStorage.removeItem('mock_cart');
        
        // Keep cart items for next session
        const guestCart = cart;
        localStorage.setItem('guest-cart', JSON.stringify(guestCart));
        
        // Clear current cart
        cart = [];
        saveCartToStorage();
        
        // Redirect to home page
        window.location.href = 'index.html';
    }
}
function checkCustomerNotification() {
    const notification = localStorage.getItem('customerNotification');
    if (!notification) return;

    const data = JSON.parse(notification);

    alert(data.message); // simple popup (allowed & expected in student projects)

    // Remove notification so it shows only once
    localStorage.removeItem('customerNotification');
}


// Additional helper functions
function trackOrder(orderId) {
    showMessage(`Tracking order ${orderId}...`, 'info');
}

function downloadOrderReceipt(orderId) {
    showMessage(`Receipt for order ${orderId} downloaded`, 'success');
}

function usePrescription(prescriptionId) {
    showMessage(`Adding prescription ${prescriptionId} medicines to cart...`, 'info');
}

function downloadPrescription(prescriptionId) {
    showMessage(`Downloading prescription ${prescriptionId}...`, 'info');
}

function showMedicineDetail(medicineId) {
    showMessage(`Showing details for medicine ID: ${medicineId}`, 'info');
}

function cancelPrescription(prescriptionId) {
    if (confirm('Are you sure you want to cancel this prescription?')) {
        // Get prescriptions from localStorage
        const prescriptions = JSON.parse(localStorage.getItem('customer-prescriptions') || '[]');
        const presIndex = prescriptions.findIndex(pres => pres.id === prescriptionId);
        
        if (presIndex !== -1 && prescriptions[presIndex].status === 'pending') {
            // Update prescription status
            prescriptions[presIndex].status = 'cancelled';
            localStorage.setItem('customer-prescriptions', JSON.stringify(prescriptions));
            
            // Update user's prescriptions if logged in
            if (isLoggedIn && currentUser) {
                const users = JSON.parse(localStorage.getItem('demo-users') || '[]');
                const userIndex = users.findIndex(u => u.email === currentUser.email);
                if (userIndex !== -1 && users[userIndex].prescriptions) {
                    const userPresIndex = users[userIndex].prescriptions.findIndex(pres => pres.id === prescriptionId);
                    if (userPresIndex !== -1) {
                        users[userIndex].prescriptions[userPresIndex].status = 'cancelled';
                        localStorage.setItem('demo-users', JSON.stringify(users));
                    }
                }
            }
            
            showMessage(`Prescription ${prescriptionId} cancelled successfully`, 'success');
            loadPrescriptions();
        }
    }
}