// Real blockchain trading using PropertyManager
(function() {
  let properties = [];
  let isAdmin = false;

  function $(id) { return document.getElementById(id); }

  function getQty(propertyId) {
    const input = document.getElementById(`amount-${propertyId}`);
    const qty = parseInt(input?.value || '1', 10);
    return Number.isFinite(qty) && qty > 0 ? qty : 1;
  }

  async function ensureWallet() {
    if (!window.web3Service) throw new Error('Web3Service not available');
    await web3Service.ensureConnected();
  }

  async function loadMarket() {
    try {
      const res = await apiService.getProperties();
      properties = res?.properties || res?.data?.properties || [];
      const market = document.querySelector('.market');
      if (!properties.length) { market.innerHTML = '<p>No properties available.</p>'; return; }
      market.innerHTML = '';
      properties.forEach(p => {
        const id = p._id || p.id;
        const div = document.createElement('div');
        div.className = 'asset';
        div.dataset.id = id;
        // Show trading controls to all users (non-admins included)
        const controls = `<input type="number" id="amount-${id}" placeholder="Enter shares (e.g., 1)" step="1" min="1">
             <button data-action="buy" data-id="${id}">Buy</button>
             <button data-action="sell" data-id="${id}" disabled>Sell</button>`;
        div.innerHTML = `
          <h3>${p.title}</h3>
          <p>Price per share: <span class="price" data-unit="eth">loading...</span></p>
          <p>Your shares: <span class="balance" data-balance="0">-</span></p>
          ${controls}
        `;
        market.appendChild(div);
      });
      // Try to update on-chain prices when possible
      updateOnChainPrices();
      updateBalances();
    } catch (err) {
      console.error('Load market failed', err);
    }
  }

  async function updateOnChainPrices() {
    if (!window.web3Service || !web3Service.isWalletConnected()) return;
    for (const p of properties) {
      try {
        const id = p._id || p.id;
        const el = document.querySelector(`.asset[data-id="${id}"] .price`);
        if (!el) continue;
        const propertyId = parseInt(p?.blockchain?.tokenId || p?.tokenId, 10);
        if (!Number.isFinite(propertyId)) { el.textContent = (p.price || 0); el.dataset.unit = 'offchain'; continue; }
        const priceWei = await web3Service.getSharePrice(propertyId);
        const priceEth = web3Service.fromWei(priceWei, 'ether');
        el.textContent = `${priceEth} ETH`;
        el.dataset.unit = 'eth';
      } catch (e) {
        // If on-chain read fails, fall back to showing USD price
        const id = p._id || p.id;
        const el = document.querySelector(`.asset[data-id="${id}"] .price`);
        if (el) {
          el.textContent = `$${(p.price || 0).toLocaleString()}`;
          el.dataset.unit = 'usd';
        }
      }
    }
  }

  async function updateBalances() {
    if (!window.web3Service || !web3Service.isWalletConnected()) return;
    for (const p of properties) {
      try {
        const id = p._id || p.id;
        const el = document.querySelector(`.asset[data-id="${id}"] .balance`);
        const sellBtn = document.querySelector(`.asset[data-id="${id}"] button[data-action="sell"]`);
        if (!el || !sellBtn) continue;
        const propertyId = parseInt(p?.blockchain?.tokenId || p?.tokenId, 10);
        if (!Number.isFinite(propertyId)) { el.textContent = '-'; sellBtn.disabled = true; continue; }
        const bal = await web3Service.getShareBalance(propertyId);
        el.textContent = bal;
        sellBtn.disabled = !(BigInt(bal) > 0n);
      } catch (e) {
        // ignore per-asset errors
      }
    }
  }

  async function handleAction(e) {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const pid = btn.dataset.id;
    console.log('Trading action click', { action, pid });
    if (!action || !pid) return;
    try {
      await ensureWallet();
      const qty = getQty(pid);
      // Assume blockchain propertyId is stored in property.blockchain.tokenId or numeric mapping
      const p = properties.find(x => String(x._id || x.id) === String(pid));
      const propertyId = parseInt(p?.blockchain?.tokenId || p?.tokenId, 10);
      if (!Number.isFinite(propertyId)) {
        alert('This property is not yet available on-chain. Ask an admin to list it in the Admin Panel.');
        return;
      }
      if (action === 'buy') {
        const receipt = await web3Service.buyShares(propertyId, qty);
        try {
          const priceWei = await web3Service.getSharePrice(propertyId);
          const totalWei = (BigInt(priceWei.toString()) * BigInt(String(qty))).toString();
          await apiService.logTrade({ txHash: receipt.transactionHash, type: 'share_purchase', propertyDbId: p._id || p.id, tokenId: propertyId, shares: qty, amountWei: totalWei, perShareWei: priceWei.toString() });
        } catch {}
        alert('Buy success: ' + receipt.transactionHash);
        updateBalances();
      } else if (action === 'sell') {
        // Guard: ensure balance is sufficient
        const bal = await web3Service.getShareBalance(propertyId);
        if (BigInt(bal) < BigInt(qty)) { alert('Insufficient shares to sell'); return; }
        // Pre-check PM liquidity to avoid revert where possible
        try {
          const [priceWei, feeBps, pmBalWei] = await Promise.all([
            web3Service.getSharePriceWei(propertyId),
            web3Service.getPlatformFeePercent(),
            web3Service.getPMBalanceWei()
          ]);
          const gross = (BigInt(priceWei) * BigInt(String(qty)));
          const fee = (gross * BigInt(feeBps)) / 10000n;
          const expected = gross - fee;
          if (BigInt(pmBalWei) < expected) {
            alert(`Sell would revert: PM liquidity too low. Needed ~${web3Service.fromWei(expected.toString(), 'ether')} ETH, available ${web3Service.fromWei(pmBalWei, 'ether')} ETH. Ask admin to Fund PM or lower amount.`);
            return;
          }
        } catch {}

        const receipt = await web3Service.sellShares(propertyId, qty);
        try {
          const priceWei = await web3Service.getSharePrice(propertyId);
          const totalWei = (BigInt(priceWei.toString()) * BigInt(String(qty))).toString();
          await apiService.logTrade({ txHash: receipt.transactionHash, type: 'share_sale', propertyDbId: p._id || p.id, tokenId: propertyId, shares: qty, amountWei: totalWei, perShareWei: priceWei.toString() });
        } catch {}
        alert('Sell success: ' + receipt.transactionHash);
        updateBalances();
        refreshStatus();
      }
    } catch (err) {
      console.error('Trading action failed', err);
      let msg = (err && (err.data?.message || err.message)) || 'Transaction failed';
      if (/Internal JSON-RPC error/i.test(msg)) {
        msg = 'Transaction rejected by node. Ensure: 1) Contracts are deployed and loaded; 2) PM has enough ETH for sells; 3) You are on Ganache (1337/5777).';
      }
      alert(msg);
    }
  }

  async function handleDistributeDividends() {
    try {
      await ensureWallet();
      // For demo purposes, distribute on first property if available
      const p = properties.find(pp => Number.isFinite(parseInt(pp?.blockchain?.tokenId || pp?.tokenId, 10)));
      if (!p) { alert('No on-chain properties found'); return; }
      const propertyId = parseInt(p.blockchain?.tokenId || p.tokenId, 10);
      // Authorization: only property owner or PM owner can distribute
      try {
        const [pmOwner, propOwner] = await Promise.all([
          web3Service.getPMOwner(),
          web3Service.getPropertyOwner(propertyId)
        ]);
        const me = web3Service.getCurrentAccount()?.toLowerCase();
        if (!me) throw new Error('Connect wallet first');
        const isOwner = (pmOwner || '').toLowerCase() === me || (propOwner || '').toLowerCase() === me;
        if (!isOwner) { alert('Only property owner or admin can distribute dividends.'); return; }
      } catch {}
      const amount = prompt('Enter dividend amount in ETH to distribute:','0.1');
      if (!amount) return;
      const receipt = await web3Service.distributeDividends(propertyId, Number(amount));
      try {
        const wei = web3Service.toWei(Number(amount), 'ether');
        await apiService.logTrade({ txHash: receipt.transactionHash, type: 'dividend_distribution', propertyDbId: p._id || p.id, tokenId: propertyId, amountWei: wei });
      } catch {}
      alert('Dividends distributed: ' + receipt.transactionHash);
    } catch (e) {
      console.error('Distribute dividends failed', e);
      alert(e?.message || 'Failed to distribute dividends');
    }
  }

  async function refreshStatus() {
    try {
      if (!window.web3Service || !web3Service.isWalletConnected()) return;
      const netId = web3Service.getNetworkId();
      const acct = web3Service.getCurrentAccount();
      const pmAddr = web3Service.contractAddresses?.PropertyManager || '-';
      const chainEl = document.getElementById('status-chain');
      const acctEl = document.getElementById('status-account');
      const pmEl = document.getElementById('status-pm');
      const pmBalEl = document.getElementById('status-pm-balance');
      if (chainEl) chainEl.textContent = String(netId);
      if (acctEl && acct) acctEl.textContent = `${acct.slice(0,6)}...${acct.slice(-4)}`;
      if (pmEl && pmAddr) pmEl.textContent = pmAddr;
      if (pmBalEl && pmAddr) {
        const balWei = await web3Service.web3.eth.getBalance(pmAddr);
        pmBalEl.textContent = web3Service.fromWei(balWei, 'ether');
      }
    } catch {}
  }

  function init() {
    // console.debug('trading.js init');
    loadMarket();
    document.body.addEventListener('click', handleAction);
    const btn = document.getElementById('connect-wallet-btn');
    if (btn) {
      btn.addEventListener('click', async () => {
        try {
          const res = await web3Service.connectWallet();
          btn.textContent = `Connected: ${res.account.slice(0, 6)}...${res.account.slice(-4)}`;
          btn.disabled = true;
        } catch (e) {
          alert(e?.message || 'Failed to connect wallet');
        }
      });
      // If already connected
      if (web3Service.isWalletConnected()) {
        const acc = web3Service.getCurrentAccount();
        btn.textContent = `Connected: ${acc.slice(0, 6)}...${acc.slice(-4)}`;
        btn.disabled = true;
      }
      window.addEventListener('walletConnected', (e) => {
        const acc = e.detail?.account;
        if (acc) {
          btn.textContent = `Connected: ${acc.slice(0, 6)}...${acc.slice(-4)}`;
          btn.disabled = true;
        }
      });
    }
    const divBtn = document.getElementById('distribute-dividends-btn');
    if (divBtn) {
      // Hide by default; show later if admin or owner
      divBtn.style.display = 'none';
      divBtn.addEventListener('click', handleDistributeDividends);
    }

    // Dividends panel: check and claim
    const checkDivBtn = document.getElementById('check-dividends-btn');
    const claimDivBtn = document.getElementById('claim-dividends-btn');
    const divPidInput = document.getElementById('dividend-property-id');
    const unclaimedEl = document.getElementById('unclaimed-dividends');
    if (checkDivBtn && divPidInput && unclaimedEl) {
      checkDivBtn.addEventListener('click', async () => {
        try {
          await ensureWallet();
          const pid = parseInt(divPidInput.value, 10);
          if (!Number.isFinite(pid)) { alert('Enter a valid property token id'); return; }
          const wei = await web3Service.getUnclaimedDividend(pid);
          const eth = web3Service.fromWei(wei, 'ether');
          unclaimedEl.textContent = `${eth} ETH`;
        } catch (e) {
          alert(e?.message || 'Failed to check dividends');
        }
      });
    }
    if (claimDivBtn && divPidInput) {
      claimDivBtn.addEventListener('click', async () => {
        try {
          await ensureWallet();
          const pid = parseInt(divPidInput.value, 10);
          if (!Number.isFinite(pid)) { alert('Enter a valid property token id'); return; }
          const receipt = await web3Service.claimDividends(pid);
          alert('Dividends claimed: ' + receipt.transactionHash);
          // refresh the amount
          try {
            const wei = await web3Service.getUnclaimedDividend(pid);
            const eth = web3Service.fromWei(wei, 'ether');
            unclaimedEl.textContent = `${eth} ETH`;
          } catch {}
        } catch (e) {
          alert(e?.data?.message || e?.message || 'Failed to claim dividends');
        }
      });
    }

    const fundBtn = document.getElementById('fund-pm-btn');
    if (fundBtn) {
      // Hide by default; only admins see this control
      fundBtn.style.display = 'none';
      const setDisabled = (disabled, label) => { fundBtn.disabled = !!disabled; if (label) fundBtn.textContent = label; };
      setDisabled(true, 'Fund PM (loading)');
      const maybeEnable = () => {
        if (window.web3Service && web3Service.isWalletConnected() && web3Service.hasContracts() && isAdmin) {
          setDisabled(false, 'Fund PM (0.2 ETH)');
          fundBtn.style.display = '';
        } else {
          fundBtn.style.display = 'none';
        }
      };
      window.addEventListener('walletConnected', maybeEnable);
      window.addEventListener('contractsLoaded', maybeEnable);
      maybeEnable();
      fundBtn.addEventListener('click', async () => {
        try {
          await ensureWallet();
          if (!isAdmin) throw new Error('Admin only action');
          if (!web3Service.hasContracts()) throw new Error('Contracts not loaded');
          await web3Service.fundPropertyManager(0.2);
          alert('Funded PM with 0.2 ETH');
          refreshStatus();
        } catch (e) {
          const msg = e?.data?.message || e?.message || 'Internal JSON-RPC error while funding';
          alert(msg);
        }
      });
    }
    window.addEventListener('walletConnected', () => { refreshStatus(); updateBalances(); updateOnChainPrices(); maybeShowDividends(); });
    window.addEventListener('contractsLoaded', () => { refreshStatus(); updateOnChainPrices(); });
    // Determine admin status
    (async () => {
      try {
        const local = apiService.getCurrentUserLocal();
        if (local) isAdmin = local.role === 'admin';
        if (!local && apiService.isAuthenticated) {
          const me = await apiService.getCurrentUser();
          if (me?.success && me.user) { apiService.setUser(me.user); isAdmin = me.user.role === 'admin'; }
        }
      } catch {}
      maybeShowDividends();
      // Toggle admin panel visibility
      const adminPanel = document.getElementById('admin-panel');
      if (adminPanel) adminPanel.style.display = isAdmin ? '' : 'none';
      // Re-render market to apply admin/non-admin controls
      loadMarket();
    })();
    refreshStatus();
  }

  // Admin panel handlers
  document.addEventListener('DOMContentLoaded', () => {
    const listBtn = document.getElementById('admin-list-onchain-btn');
    const listIdInput = document.getElementById('admin-list-property-db-id');
    const listResult = document.getElementById('admin-list-result');
    if (listBtn && listIdInput) {
      listBtn.addEventListener('click', async () => {
        try {
          if (!apiService.isAuthenticated() || !apiService.isAdmin()) throw new Error('Admin only');
          const id = (listIdInput.value || '').trim();
          if (!id) { alert('Enter property DB id'); return; }
          const res = await apiService.request(`/properties/${encodeURIComponent(id)}/list-onchain`, { method: 'POST' });
          if (res?.success) {
            listResult.textContent = `Listed on-chain. Tx: ${res?.tx?.hash || '-'}; tokenId: ${res?.data?.blockchain?.tokenId || '-'}`;
            // refresh local state
            loadMarket();
            updateOnChainPrices();
          } else {
            listResult.textContent = 'Failed to list on-chain';
          }
        } catch (e) {
          alert(e?.message || 'Failed to list on-chain');
        }
      });
    }
    const priceBtn = document.getElementById('admin-update-share-price-btn');
    const priceInputId = document.getElementById('admin-property-db-id');
    const priceInput = document.getElementById('admin-per-share-eth');
    const priceResult = document.getElementById('admin-price-result');
    if (priceBtn && priceInputId && priceInput) {
      priceBtn.addEventListener('click', async () => {
        try {
          if (!apiService.isAuthenticated() || !apiService.isAdmin()) throw new Error('Admin only');
          const id = (priceInputId.value || '').trim();
          const perShareEth = Number(priceInput.value);
          if (!id) { alert('Enter property DB id'); return; }
          if (!(perShareEth > 0)) { alert('Enter a positive price'); return; }
          const res = await apiService.request(`/properties/${encodeURIComponent(id)}/set-share-price`, { method: 'POST', body: JSON.stringify({ perShareEth }) });
          priceResult.textContent = res?.success ? `Updated. New per-share: ${perShareEth} ETH` : 'Failed to update';
          updateOnChainPrices();
        } catch (e) {
          alert(e?.message || 'Failed to update share price');
        }
      });
    }

    const reserveBtn = document.getElementById('admin-update-reserve-btn');
    const reserveInput = document.getElementById('admin-reserve-bps');
    const reserveResult = document.getElementById('admin-reserve-result');
    if (reserveBtn && reserveInput) {
      reserveBtn.addEventListener('click', async () => {
        try {
          if (!apiService.isAuthenticated() || !apiService.isAdmin()) throw new Error('Admin only');
          const reserveBps = Number(reserveInput.value);
          if (!Number.isFinite(reserveBps) || reserveBps < 0 || reserveBps > 5000) { alert('Enter reserve between 0 and 5000'); return; }
          const res = await apiService.request('/admin/liquidity-reserve', { method: 'POST', body: JSON.stringify({ reserveBps }) });
          reserveResult.textContent = res?.success ? `Reserve set to ${reserveBps} bps` : 'Failed to update';
        } catch (e) {
          alert(e?.message || 'Failed to update liquidity reserve');
        }
      });
    }
  });

  async function maybeShowDividends() {
    const divBtn = document.getElementById('distribute-dividends-btn');
    if (!divBtn) return;
    // Admins always see it
    if (isAdmin) { divBtn.style.display = ''; return; }
    try {
      // Show if current wallet is owner of at least one on-chain property
      if (!window.web3Service || !web3Service.isWalletConnected()) { divBtn.style.display = 'none'; return; }
      const acct = web3Service.getCurrentAccount()?.toLowerCase();
      if (!acct) { divBtn.style.display = 'none'; return; }
      const onChainProps = properties.filter(pp => Number.isFinite(parseInt(pp?.blockchain?.tokenId || pp?.tokenId, 10)));
      for (const pp of onChainProps) {
        const propertyId = parseInt(pp.blockchain?.tokenId || pp.tokenId, 10);
        try {
          const [details, pmOwner] = await Promise.all([
            web3Service.getPropertyDetails(propertyId),
            web3Service.getPMOwner()
          ]);
          const owner = (details?.propertyOwner || '').toLowerCase();
          const isOwner = owner === acct || (pmOwner || '').toLowerCase() === acct;
          if (isOwner) { divBtn.style.display = ''; return; }
        } catch {}
      }
      divBtn.style.display = 'none';
    } catch { divBtn.style.display = 'none'; }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
