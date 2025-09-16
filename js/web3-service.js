// Re-export from consolidated location
// (Copied from Nexus/js/web3-service.js)

class Web3Service {
  constructor() {
    this.web3 = null;
    this.account = null;
    this.contracts = {};
    this.networkId = null;
    this.isConnected = false;
    this.contractAddresses = { PropertyManager: null, PropertyToken: null, FractionalToken: null };
    this.init();
  }
  async init() {
    if (typeof window.ethereum !== 'undefined') {
      this.web3 = new Web3(window.ethereum);
      window.ethereum.on('accountsChanged', (a) => this.handleAccountsChanged(a));
      window.ethereum.on('chainChanged', () => window.location.reload());
      const accounts = await window.ethereum.request({ method: 'eth_accounts' });
      if (accounts.length > 0) await this.setAccount(accounts[0]);
    } else {
      console.warn('MetaMask not detected.');
    }
  }
  async ensureConnected() {
    if (!this.isConnected || !this.account) {
      await this.connectWallet();
    }
    if (!this.contracts || !this.contracts.PropertyManager) {
      await this.loadContracts();
    }
  }
  async connectWallet() {
    if (!window.ethereum) throw new Error('MetaMask not detected');
    const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
    if (!accounts.length) throw new Error('No accounts found');
    await this.setAccount(accounts[0]);
    await this.checkNetwork();
    await this.loadContracts();
    return { success: true, account: this.account, networkId: this.networkId };
  }
  async setAccount(account) {
    this.account = account; this.isConnected = true; this.networkId = await this.web3.eth.net.getId();
    window.dispatchEvent(new CustomEvent('walletConnected', { detail: { account, networkId: this.networkId } }));
  }
  handleAccountsChanged(accounts) { if (!accounts.length) this.disconnect(); else if (accounts[0] !== this.account) this.setAccount(accounts[0]); }
  disconnect() { this.account = null; this.isConnected = false; this.contracts = {}; window.dispatchEvent(new CustomEvent('walletDisconnected')); }
  async checkNetwork() {
    // Prefer Ganache default 1337, fallback to 5777; handle both 8545/7545 RPCs
    const preferred = 1337;
    const alt = 5777;
    const current = await this.web3.eth.net.getId();
    if (current === preferred || current === alt) return;
    const trySwitch = async (chainId) => {
      try {
        await window.ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: this.web3.utils.toHex(chainId) }] });
        return true;
      } catch (e) {
        if (e.code === 4902) {
          await this.addGanacheNetwork(chainId);
          return true;
        }
        // -32002 means a request is already pending in MetaMask UI
        if (e.code === -32002) {
          console.warn('MetaMask request already pending. Check the extension popup.');
          throw e;
        }
        return false;
      }
    };
    if (!(await trySwitch(preferred))) {
      if (!(await trySwitch(alt))) {
        throw new Error('Failed to switch/add Ganache network (1337/5777).');
      }
    }
  }
  async addGanacheNetwork(chainId = 1337) {
    const name = chainId === 1337 ? 'Ganache Local 1337' : 'Ganache Local 5777';
    const rpcUrls = [
      'http://localhost:8545',
      'http://127.0.0.1:8545',
      'http://localhost:7545',
      'http://127.0.0.1:7545'
    ];
    await window.ethereum.request({
      method: 'wallet_addEthereumChain',
      params: [{
        chainId: this.web3.utils.toHex(chainId),
        chainName: name,
        nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
        rpcUrls
      }]
    });
  }
  async loadContracts() {
    try {
      const info = await apiService.getContractInfo();
      if (!info?.success) throw new Error('Failed to load contract info');
      const pmAddr = info?.data?.propertyManager?.address || null;
      const ptAddr = info?.data?.propertyToken?.address || null;
      const ftAddr = info?.data?.fractionalToken?.address || null;
      const pmAbi = info?.data?.propertyManager?.abi || null;
      const ptAbi = info?.data?.propertyToken?.abi || null;
      const ftAbi = info?.data?.fractionalToken?.abi || null;
      this.contractAddresses = { PropertyManager: pmAddr, PropertyToken: ptAddr, FractionalToken: ftAddr };
      if (pmAbi && pmAddr) this.contracts.PropertyManager = new this.web3.eth.Contract(pmAbi, pmAddr);
      if (ptAbi && ptAddr) this.contracts.PropertyToken = new this.web3.eth.Contract(ptAbi, ptAddr);
      if (ftAbi && ftAddr) this.contracts.FractionalToken = new this.web3.eth.Contract(ftAbi, ftAddr);
      if (!pmAbi || !pmAddr) {
        console.warn('PropertyManager contract info incomplete (missing address or ABI). Trading actions will fail.');
      }
      try { window.dispatchEvent(new CustomEvent('contractsLoaded', { detail: { addresses: this.contractAddresses } })); } catch (e) {}
    } catch (e) { console.warn('Contracts load failed', e); }
  }
  getPMAddress() { return this.contractAddresses?.PropertyManager || null; }
  async getFTAbi() { const info = await apiService.getContractInfo(); return info?.data?.fractionalToken?.abi || null; }
  async ensureApproval(propertyId, shares) {
    const ftAddr = await this.getFractionalTokenAddress(propertyId);
    if (!ftAddr) return;
    const ftAbi = await this.getFTAbi();
    if (!ftAbi) return;
    const pmAddr = this.getPMAddress();
    if (!pmAddr) return;
    const ft = new this.web3.eth.Contract(ftAbi, ftAddr);
    const allowance = await ft.methods.allowance(this.account, pmAddr).call();
    const needed = BigInt(String(shares));
    const current = BigInt(allowance.toString());
    if (current >= needed) return;
    await ft.methods.approve(pmAddr, needed.toString()).send({ from: this.account });
  }
  hasContracts() { return !!(this.contracts && this.contracts.PropertyManager); }
  getPM() { return this.contracts.PropertyManager; }
  async getPMOwner() {
    await this.ensureConnected();
    const pm = this.getPM();
    if (!pm) throw new Error('PropertyManager not loaded');
    return await pm.methods.owner().call();
  }
  async getPropertyOwner(propertyId) {
    const details = await this.getPropertyDetails(propertyId);
    return details?.propertyOwner || null;
  }
  async getPlatformFeePercent() {
    await this.ensureConnected();
    const pm = this.getPM();
    if (!pm) throw new Error('PropertyManager not loaded');
    const p = await pm.methods.platformFeePercent().call();
    return Number(p);
  }
  async getPMBalanceWei() {
    await this.ensureConnected();
    const addr = this.getPMAddress();
    if (!addr) throw new Error('PropertyManager address unknown');
    return await this.web3.eth.getBalance(addr);
  }
  async getSharePriceWei(propertyId) {
    const p = await this.getSharePrice(propertyId);
    return p?.toString?.() ?? String(p);
  }
  async getPropertyDetails(propertyId) {
    await this.ensureConnected();
    const pm = this.getPM();
    if (!pm) throw new Error('PropertyManager not loaded');
    return await pm.methods.getPropertyDetails(String(propertyId)).call();
  }
  async getFractionalTokenAddress(propertyId) {
    const details = await this.getPropertyDetails(propertyId);
    return details.fractionalTokenAddress;
  }
  async getShareBalance(propertyId) {
    await this.ensureConnected();
    const ftAddr = await this.getFractionalTokenAddress(propertyId);
    if (!ftAddr) return '0';
    const info = await apiService.getContractInfo();
    const ftAbi = info?.data?.fractionalToken?.abi;
    if (!ftAbi) return '0';
    const ft = new this.web3.eth.Contract(ftAbi, ftAddr);
    const bal = await ft.methods.balanceOf(this.account).call();
    return bal?.toString?.() ?? String(bal);
  }
  async getFractionalTokenContract(propertyId) {
    await this.ensureConnected();
    const ftAddr = await this.getFractionalTokenAddress(propertyId);
    if (!ftAddr) return null;
    const info = await apiService.getContractInfo();
    const ftAbi = info?.data?.fractionalToken?.abi;
    if (!ftAbi) return null;
    return new this.web3.eth.Contract(ftAbi, ftAddr);
  }
  async getUnclaimedDividend(propertyId) {
    const ft = await this.getFractionalTokenContract(propertyId);
    if (!ft) return '0';
    const amt = await ft.methods.getUnclaimedDividend(this.account).call();
    return amt?.toString?.() ?? String(amt);
  }
  async claimDividends(propertyId) {
    const ft = await this.getFractionalTokenContract(propertyId);
    if (!ft) throw new Error('FractionalToken not available');
    return await ft.methods.claimDividend().send({ from: this.account });
  }
  async fundPropertyManager(amountEth) {
    await this.ensureConnected();
    if (!this.hasContracts()) throw new Error('Contracts not loaded');
    const pmAddr = this.contractAddresses.PropertyManager;
    if (!pmAddr) throw new Error('PropertyManager address unknown');
    const value = this.web3.utils.toWei(amountEth.toString(), 'ether');
    // Prefer calling explicit payable function for better gas estimation
    const pm = this.getPM();
    if (pm && pm.methods && pm.methods.deposit) {
      try {
        const gasEstimate = await pm.methods.deposit().estimateGas({ from: this.account, value });
        const padded = Math.floor(Number(gasEstimate) * 1.2) || 80000;
        return await pm.methods.deposit().send({ from: this.account, value, gas: padded.toString() });
      } catch (e) {
        // Fallback to direct transfer with a safe gas limit
        const params = { from: this.account, to: pmAddr, value };
        let gas = 80000;
        try { gas = await this.web3.eth.estimateGas(params); } catch {}
        return await this.web3.eth.sendTransaction({ ...params, gas });
      }
    }
    // Ultimate fallback: plain value transfer with safe gas
    const params = { from: this.account, to: pmAddr, value };
    let gas = 80000;
    try { gas = await this.web3.eth.estimateGas(params); } catch {}
    return await this.web3.eth.sendTransaction({ ...params, gas });
  }
  async getSharePrice(propertyId) {
    await this.ensureConnected();
    const pm = this.getPM();
    if (!pm) throw new Error('PropertyManager not loaded — deploy contracts or set addresses.');
    const details = await pm.methods.getPropertyDetails(propertyId).call();
    return details.sharePrice; // wei
  }
  async buyShares(propertyId, shares) {
    await this.ensureConnected();
    const pm = this.getPM();
    if (!pm) throw new Error('PropertyManager not loaded — cannot buy.');
    const priceWei = await this.getSharePrice(propertyId);
    const totalWei = (BigInt(priceWei.toString()) * BigInt(String(shares))).toString();
    const tx = await pm.methods.purchaseShares(String(propertyId), String(shares)).send({ from: this.account, value: totalWei });
    return tx;
  }
  async sellShares(propertyId, shares) {
    await this.ensureConnected();
    const pm = this.getPM();
    if (!pm) throw new Error('PropertyManager not loaded — cannot sell.');
    const tx = await pm.methods.sellShares(String(propertyId), String(shares)).send({ from: this.account });
    return tx;
  }
  async distributeDividends(propertyId, amountEth) {
    await this.ensureConnected();
    const pm = this.getPM();
    if (!pm) throw new Error('PropertyManager not loaded');
    const value = this.web3.utils.toWei(amountEth.toString(), 'ether');
    const tx = await pm.methods.distributeDividends(propertyId).send({ from: this.account, value });
    return tx;
  }
  async getBalance(address = null) { if (!this.web3) return 0; const a = address || this.account; if (!a) return 0; const b = await this.web3.eth.getBalance(a); return this.web3.utils.fromWei(b, 'ether'); }
  async sendTransaction(to, value, data = '0x') {
    if (!this.account) throw new Error('No wallet connected');
    const tx = { from: this.account, to, value: this.web3.utils.toWei(value.toString(), 'ether'), data };
    try {
      const gas = await this.web3.eth.estimateGas(tx);
      return await this.web3.eth.sendTransaction({ ...tx, gas });
    } catch {
      // Provide a reasonable fallback gas for simple transfers
      return await this.web3.eth.sendTransaction({ ...tx, gas: 80000 });
    }
  }
  isWalletConnected() { return this.isConnected && !!this.account; }
  getCurrentAccount() { return this.account; }
  getNetworkId() { return this.networkId; }
  fromWei(a, u = 'ether') { if (!this.web3) return 0; return this.web3.utils.fromWei(a.toString(), u); }
  toWei(a, u = 'ether') { if (!this.web3) return 0; return this.web3.utils.toWei(a.toString(), u); }
  isValidAddress(addr) { if (!this.web3) return false; return this.web3.utils.isAddress(addr); }
}

window.web3Service = new Web3Service();
