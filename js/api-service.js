// Re-export from consolidated location
// (Copied from Nexus/js/api-service.js)

class ApiService {
  constructor() {
    const override = (typeof window !== 'undefined' && window.__API_BASE_URL__) ? String(window.__API_BASE_URL__) : '';
    if (override) {
      this.baseURL = override.endsWith('/api') ? override : `${override.replace(/\/$/, '')}/api`;
    } else {
      const proto = (typeof window !== 'undefined' && window.location && window.location.protocol.startsWith('http')) ? window.location.protocol : 'http:';
      const host = (typeof window !== 'undefined' && window.location && window.location.hostname) ? window.location.hostname : 'localhost';
      const port = (typeof window !== 'undefined' && window.location && window.location.port === '3000') ? window.location.port : '3000';
      // If already on port 3000, use same origin; otherwise target backend at host:3000
      if (typeof window !== 'undefined' && window.location && window.location.port === '3000') {
        this.baseURL = `${window.location.origin}/api`;
      } else {
        this.baseURL = `${proto}//${host}:${port}/api`;
      }
    }
    this.token = localStorage.getItem('authToken');
    this.user = JSON.parse(localStorage.getItem('user') || 'null');
  }
  setToken(token) { this.token = token; localStorage.setItem('authToken', token); window.dispatchEvent(new Event('auth-changed')); }
  setUser(user) { this.user = user; localStorage.setItem('user', JSON.stringify(user)); window.dispatchEvent(new Event('auth-changed')); }
  clearAuth() { this.token = null; this.user = null; localStorage.removeItem('authToken'); localStorage.removeItem('user'); window.dispatchEvent(new Event('auth-changed')); }
  getHeaders() { const h = { 'Content-Type': 'application/json' }; if (this.token) h['Authorization'] = `Bearer ${this.token}`; return h; }
  async request(endpoint, options = {}) {
    const url = `${this.baseURL}${endpoint}`;
    const isFormData = options && options.body && typeof FormData !== 'undefined' && options.body instanceof FormData;
    const baseHeaders = this.getHeaders();
    if (isFormData) {
      // Remove Content-Type so browser can set proper multipart boundary
      delete baseHeaders['Content-Type'];
    }
    const config = { headers: baseHeaders, ...options };
    let resp;
    try {
      resp = await fetch(url, config);
    } catch (networkErr) {
      const err = new Error(`Network error: failed to reach API at ${url}. Is the server running?`);
      err.cause = networkErr;
      err.isNetworkError = true;
      throw err;
    }
    let data = null;
    try {
      data = await resp.json();
    } catch (e) {
      // Non-JSON response
    }
    if (!resp.ok) {
      const serverMsg = (data && (data.error || data.message)) || undefined;
      const err = new Error(serverMsg || `HTTP ${resp.status} ${resp.statusText}`);
      err.status = resp.status;
      err.details = data;
      throw err;
    }
    return data;
  }
  async register(userData) { return this.request('/auth/register', { method: 'POST', body: JSON.stringify(userData) }); }
  async login(credentials) { const r = await this.request('/auth/login', { method: 'POST', body: JSON.stringify(credentials) }); if (r.success && r.token) { this.setToken(r.token); this.setUser(r.user);} return r; }
  async walletLogin(walletData) { const r = await this.request('/auth/login', { method: 'POST', body: JSON.stringify(walletData) }); if (r.success && r.token) { this.setToken(r.token); this.setUser(r.user);} return r; }
  async connectWallet(walletAddress) { return this.request('/auth/connect-wallet', { method: 'POST', body: JSON.stringify({ walletAddress }) }); }
  async getCurrentUser() { return this.request('/auth/me'); }
  async updateProfile(profileData) { return this.request('/auth/profile', { method: 'PUT', body: JSON.stringify(profileData) }); }
  async getProperties(filters = {}) { const q = new URLSearchParams(filters).toString(); return this.request(q ? `/properties?${q}` : '/properties'); }
  async getProperty(id) { return this.request(`/properties/${id}`); }
  async createProperty(propertyData) { return this.request('/properties', { method: 'POST', body: JSON.stringify(propertyData) }); }
  async updateProperty(id, propertyData) { return this.request(`/properties/${id}`, { method: 'PUT', body: JSON.stringify(propertyData) }); }
  async getPropertyAnalytics(id) { return this.request(`/properties/${id}/analytics`); }
  async getPropertyTransactions(id, pagination = {}) { const q = new URLSearchParams(pagination).toString(); return this.request(q ? `/properties/${id}/transactions?${q}` : `/properties/${id}/transactions`); }
  async getPropertyShareholders(id, pagination = {}) { const q = new URLSearchParams(pagination).toString(); return this.request(q ? `/properties/${id}/shareholders?${q}` : `/properties/${id}/shareholders`); }
  async buyShares(tradeData) { return this.request('/trading/buy', { method: 'POST', body: JSON.stringify(tradeData) }); }
  async sellShares(tradeData) { return this.request('/trading/sell', { method: 'POST', body: JSON.stringify(tradeData) }); }
  async transferShares(transferData) { return this.request('/trading/transfer', { method: 'POST', body: JSON.stringify(transferData) }); }
  async getTradingHistory(filters = {}) { const q = new URLSearchParams(filters).toString(); return this.request(q ? `/trading/history?${q}` : '/trading/history'); }
  async getPortfolio() { return this.request('/trading/portfolio'); }
  async getMarketData(propertyId) { return this.request(`/trading/market/${propertyId}`); }
  async cancelTransaction(transactionId) { return this.request(`/trading/cancel/${transactionId}`, { method: 'PUT' }); }
  async getUserDashboard() { return this.request('/users/dashboard'); }
  async getUserPortfolio(sortOptions = {}) { const q = new URLSearchParams(sortOptions).toString(); return this.request(q ? `/users/portfolio?${q}` : '/users/portfolio'); }
  async getUserTransactions(filters = {}) { const q = new URLSearchParams(filters).toString(); return this.request(q ? `/users/transactions?${q}` : '/users/transactions'); }
  async logTrade(payload) { return this.request('/trading/log', { method: 'POST', body: JSON.stringify(payload) }); }
  async getUserAnalytics() { return this.request('/users/analytics'); }
  async getUserNotifications(filters = {}) { const q = new URLSearchParams(filters).toString(); return this.request(q ? `/users/notifications?${q}` : '/users/notifications'); }
  async getFavoriteProperties() { return this.request('/users/favorites'); }
  async addToFavorites(propertyId) { return this.request(`/users/favorites/${propertyId}`, { method: 'POST' }); }
  async removeFromFavorites(propertyId) { return this.request(`/users/favorites/${propertyId}`, { method: 'DELETE' }); }
  async getBlockchainStatus() { return this.request('/blockchain/status'); }
  async getContractInfo() { return this.request('/blockchain/contracts'); }
  async getWalletBalance(address) { return this.request(`/blockchain/balance/${address}`); }
  async validateAddress(address) { return this.request('/blockchain/validate-address', { method: 'POST', body: JSON.stringify({ address }) }); }
  async getTransactionReceipt(hash) { return this.request(`/blockchain/transaction/${hash}`); }
  async estimateGas(operation, operationData) { return this.request('/blockchain/estimate-gas', { method: 'POST', body: JSON.stringify({ operation, ...operationData }) }); }
  async getAdminDashboard() { return this.request('/admin/dashboard'); }
  async getAdminAnalytics(period = '30d') { return this.request(`/admin/analytics?period=${period}`); }
  async getSystemHealth() { return this.request('/admin/health'); }
  async getAllUsers(filters = {}) { const q = new URLSearchParams(filters).toString(); return this.request(q ? `/admin/users?${q}` : '/admin/users'); }
  async updateUser(userId, userData) { return this.request(`/admin/users/${userId}`, { method: 'PUT', body: JSON.stringify(userData) }); }
  async getAllProperties(filters = {}) { const q = new URLSearchParams(filters).toString(); return this.request(q ? `/admin/properties?${q}` : '/admin/properties'); }
  async getAllTransactions(filters = {}) { const q = new URLSearchParams(filters).toString(); return this.request(q ? `/admin/transactions?${q}` : '/admin/transactions'); }
  isAuthenticated() { return !!this.token && !!this.user; }
  isAdmin() { return this.user && this.user.role === 'admin'; }
  getCurrentUserLocal() { return this.user; }
  getUserWallet() { return this.user?.walletAddress || null; }
}

window.apiService = new ApiService();
