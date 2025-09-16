let apiService;

document.addEventListener('DOMContentLoaded', async () => {
  try {
    apiService = window.apiService || new ApiService();
    setupEventListeners();
    await checkExistingAuth();
    console.log('Login page initialized');
  } catch (error) {
    console.error('Failed to initialize:', error);
  }
});

function setupEventListeners() {
  const loginForm = document.getElementById('login-form');
  if (loginForm) {
    // Ensure default submit doesn't navigate (safety guard)
    loginForm.setAttribute('method', 'post');
    loginForm.setAttribute('action', '#');
    loginForm.addEventListener('submit', handleLogin);
    console.log('Attached submit handler to login-form');
  }
  
  const registerForm = document.getElementById('register-form');
  if (registerForm) {
    // Ensure default submit doesn't navigate (safety guard)
    registerForm.setAttribute('method', 'post');
    registerForm.setAttribute('action', '#');
    registerForm.addEventListener('submit', handleRegister);
    console.log('Attached submit handler to register-form');
  }
}

async function checkExistingAuth() {
  try {
    const token = localStorage.getItem('authToken');
    if (token) {
      const response = await apiService.getCurrentUser();
      if (response && response.success) {
        redirectUser(response.user);
      } else {
        localStorage.removeItem('authToken');
      }
    }
  } catch (error) {
    console.error('Auth check failed:', error);
    localStorage.removeItem('authToken');
  }
}

async function handleLogin(e) {
  e.preventDefault();
  
  const formData = new FormData(e.target);
  const identifier = formData.get('identifier') || document.getElementById('login-identifier')?.value;
  const password = formData.get('password');
  
  if (!identifier || !password) {
    showMessage('Please fill in all fields', 'error');
    return;
  }
  
  showLoading(true);
  
  try {
    // enhanced-server expects 'identifier' for login (email or username)
    const response = await apiService.login({ identifier, password });
    
    if (response && response.success) {
      localStorage.setItem('authToken', response.token);
      showMessage('Login successful!', 'success');
      
      setTimeout(() => {
        redirectUser(response.user);
      }, 800);
    } else {
      showMessage(response.message || 'Login failed', 'error');
    }
  } catch (error) {
    console.error('Login error:', error);
    const msg = error?.details?.error || error?.message || 'Login failed. Please try again.';
    showMessage(msg, 'error');
  } finally {
    showLoading(false);
  }
}

async function handleRegister(e) {
  e.preventDefault();
  
  const formData = new FormData(e.target);
  const username = formData.get('username') || document.getElementById('reg-name')?.value;
  const email = formData.get('email');
  const phone = formData.get('phone') || document.getElementById('reg-phone')?.value;
  const password = formData.get('password');
  const confirmPassword = formData.get('confirmPassword');
  const role = formData.get('role') || 'user';
  
  if (!username || !email || !phone || !password || !confirmPassword || !role) {
    showMessage('Please fill in all fields', 'error');
    return;
  }
  
  if (password !== confirmPassword) {
    showMessage('Passwords do not match', 'error');
    return;
  }
  
  if (password.length < 6) {
    showMessage('Password must be at least 6 characters', 'error');
    return;
  }
  
  showLoading(true);
  
  try {
    const response = await apiService.register({
      username,
      email,
      phone,
      password,
      role
    });
    
    if (response && response.success) {
      showMessage('Registration successful!', 'success');
      
      setTimeout(() => {
        showForm('login');
        document.getElementById('register-form').reset();
      }, 1200);
    } else {
      showMessage(response.message || 'Registration failed', 'error');
    }
  } catch (error) {
    console.error('Registration error:', error);
    const msg = error?.details?.error || error?.message || 'Registration failed. Please try again.';
    showMessage(msg, 'error');
  } finally {
    showLoading(false);
  }
}

async function connectWalletAndLogin() {
  try {
    console.log('Connect Wallet button clicked');
    if (!window.ethereum) {
      showMessage('MetaMask not detected. Open in Chrome/Brave with MetaMask.', 'error');
      return;
    }
    showMessage('Requesting wallet access...', 'info');
    showLoading(true);

    const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
    console.log('Accounts response:', accounts);
    
    if (!accounts || accounts.length === 0) {
      showMessage('No accounts returned from MetaMask.', 'error');
      return;
    }

    const walletAddress = accounts[0];
    const response = await apiService.walletLogin({ walletAddress });
    
    if (response && response.success) {
      localStorage.setItem('authToken', response.token);
      showMessage('Wallet connected!', 'success');
      setTimeout(() => redirectUser(response.user), 800);
    } else {
      showMessage(response?.error || 'Wallet not registered. Please register with email first.', 'error');
    }
  } catch (error) {
    console.error('MetaMask error:', error);
    const msg = error?.message || 'Failed to connect MetaMask';
    showMessage(msg, 'error');
  } finally {
    showLoading(false);
  }
}

function showForm(type) {
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  const tabs = document.querySelectorAll('.tab');
  
  loginForm?.classList.remove('active');
  registerForm?.classList.remove('active');
  tabs.forEach(tab => tab.classList.remove('active'));
  
  if (type === 'login') {
    loginForm?.classList.add('active');
    tabs[0]?.classList.add('active');
  } else {
    registerForm?.classList.add('active');
    tabs[1]?.classList.add('active');
  }
}

function redirectUser(user) {
  if (user.role === 'admin') {
    window.location.href = 'admin.html';
  } else {
    window.location.href = 'NexusPlay.html';
  }
}

function showLoading(show) {
  const overlay = document.getElementById('loading-overlay');
  if (overlay) {
    overlay.style.display = show ? 'flex' : 'none';
  }
}

function showMessage(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = 'toast-message';
  toast.textContent = message;
  toast.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    padding: 15px 20px;
    border-radius: 8px;
    color: white;
    font-weight: 500;
    z-index: 10000;
    background-color: ${type === 'success' ? '#10b981' : type === 'error' ? '#ef4444' : '#6b7280'};
  `;
  
  document.body.appendChild(toast);
  
  setTimeout(() => {
    toast.remove();
  }, 3500);
}

window.showForm = showForm;
window.connectWalletAndLogin = connectWalletAndLogin;
