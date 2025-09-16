async function fetchAndRender() {
  const listDiv = document.getElementById('property-list');
  listDiv.innerHTML = 'Loading...';
  try {
    const res = await apiService.getProperties({ sort: 'newest' });
    const props = res?.properties || res?.data?.properties || [];
    listDiv.innerHTML = '';
    if (!props.length) {
      listDiv.textContent = 'No properties yet.';
      return;
    }
    props.forEach(p => {
      const img = (Array.isArray(p.images) && p.images[0]) ? p.images[0] : 'img/property1.jpg';
      const div = document.createElement('div');
      div.className = 'property-item';
      const onChain = !!(p.blockchain?.tokenId);
      const dbId = p._id || p.id;
      div.innerHTML = `
        <img src="${img}" alt="${p.title}">
        <div>
          <h3>${p.title}</h3>
          <p>Price: $${(p.price || 0).toLocaleString()}</p>
          <p>${p.description || ''}</p>
          ${onChain ? `<p>On-chain tokenId: ${p.blockchain.tokenId}</p>` : `<button class="list-onchain" data-id="${dbId}">List On-Chain</button>`}
          <div class="item-actions">
            ${onChain ? `
              <div class="inline-control">
                <input type="number" step="0.0001" class="per-share-eth" placeholder="Per-share (ETH)" data-id="${dbId}">
                <button class="update-price" data-id="${dbId}">Update Price</button>
              </div>
              <div class="inline-control">
                <input type="number" step="0.0001" class="div-amount" placeholder="Dividend (ETH)" data-tokenid="${p.blockchain.tokenId}">
                <button class="distribute-div" data-tokenid="${p.blockchain.tokenId}" data-db-id="${dbId}">Distribute</button>
              </div>
            ` : ''}
              <button class="delete-prop" data-id="${dbId}" ${onChain ? 'disabled title="Disable: property is listed on-chain"' : ''}>Delete Listing</button>
          </div>
        </div>
      `;
      listDiv.appendChild(div);
    });
  } catch (err) {
    listDiv.textContent = err?.details?.error || err.message || 'Failed to load properties';
  }
}

document.getElementById('property-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const fd = new FormData();
    fd.append('title', document.getElementById('prop-name').value);
    fd.append('description', document.getElementById('prop-desc').value);
    fd.append('price', document.getElementById('prop-price').value);
    fd.append('category', 'residential');
    // If prop-image is a URL text field, server expects files; allow empty
    const imageUrl = document.getElementById('prop-image').value;
    if (imageUrl) {
      // For now, store the URL as an image entry without upload
      // This requires server to accept images array when empty files; fallback: include in description
    }
    // Multer field name is 'images'. Leaving empty means no upload.
    const res = await apiService.request('/properties', { method: 'POST', body: fd });
    if (res?.success) {
      alert('Property created');
      e.target.reset();
      fetchAndRender();
    }
  } catch (err) {
    alert(err?.details?.error || err.message || 'Failed to create property');
  }
});

fetchAndRender();

document.body.addEventListener('click', async (e) => {
  const listBtn = e.target.closest('button.list-onchain');
  const delBtn = e.target.closest('button.delete-prop');
  const updBtn = e.target.closest('button.update-price');
  const distBtn = e.target.closest('button.distribute-div');
  if (!(listBtn || delBtn || updBtn || distBtn)) return;

  if (listBtn) {
    const id = listBtn.dataset.id;
    try {
      listBtn.disabled = true; listBtn.textContent = 'Listing...';
      const res = await apiService.request(`/properties/${id}/list-onchain`, { method: 'POST' });
      alert('Listed on-chain. TokenId: ' + (res?.data?.blockchain?.tokenId ?? 'unknown'));
      fetchAndRender();
    } catch (err) {
      alert(err?.details?.error || err.message || 'Failed to list on-chain');
    } finally {
      listBtn.disabled = false; listBtn.textContent = 'List On-Chain';
    }
  }

  if (delBtn) {
    const id = delBtn.dataset.id;
    if (!confirm('Delete this property listing? This cannot be undone.')) return;
    try {
      delBtn.disabled = true; delBtn.textContent = 'Deleting...';
      await apiService.request(`/properties/${id}`, { method: 'DELETE' });
      fetchAndRender();
    } catch (err) {
      alert(err?.details?.error || err.message || 'Failed to delete property');
    } finally {
      delBtn.disabled = false; delBtn.textContent = 'Delete Listing';
    }
  }

  if (updBtn) {
    const card = updBtn.closest('.property-item');
    const input = card && card.querySelector('input.per-share-eth');
    const id = updBtn.dataset.id;
    const perShareEth = Number(input?.value);
    if (!(perShareEth > 0)) { alert('Enter per-share price > 0'); return; }
    try {
      updBtn.disabled = true; updBtn.textContent = 'Updating...';
      const res = await apiService.request(`/properties/${encodeURIComponent(id)}/set-share-price`, { method: 'POST', body: JSON.stringify({ perShareEth }) });
      alert(res?.success ? `Share price updated to ${perShareEth} ETH` : 'Failed to update');
    } catch (err) {
      alert(err?.details?.error || err.message || 'Failed to update share price');
    } finally {
      updBtn.disabled = false; updBtn.textContent = 'Update Price';
    }
  }

  if (distBtn) {
    const tokenId = parseInt(distBtn.dataset.tokenid, 10);
    const card = distBtn.closest('.property-item');
    const input = card && card.querySelector('input.div-amount');
    const amountEth = Number(input?.value);
    if (!Number.isFinite(tokenId)) { alert('Invalid token id'); return; }
    if (!(amountEth > 0)) { alert('Enter amount > 0'); return; }
    try {
      distBtn.disabled = true; distBtn.textContent = 'Distributing...';
      const dbId = distBtn.dataset.dbId;
      // Prefer server-side route (admin-auth) to avoid wallet authorization issues
      try {
        const res = await apiService.request(`/properties/${encodeURIComponent(dbId)}/distribute-dividends`, { method: 'POST', body: JSON.stringify({ amountEth }) });
        alert(res?.success ? 'Distributed. Tx: ' + (res?.tx?.txHash || '-') : 'Failed to distribute');
      } catch (serverErr) {
        // Fallback to direct on-chain if server route unavailable or unauthorized
        const receipt = await web3Service.distributeDividends(tokenId, amountEth);
        alert('Distributed. Tx: ' + receipt.transactionHash);
        try {
          const wei = web3Service.toWei(amountEth, 'ether');
          await apiService.logTrade({ txHash: receipt.transactionHash, type: 'dividend_distribution', tokenId, amountWei: wei });
        } catch {}
      }
    } catch (err) {
      alert(err?.data?.message || err?.message || 'Failed to distribute dividends');
    } finally {
      distBtn.disabled = false; distBtn.textContent = 'Distribute';
    }
  }
});

// Admin Controls wiring
document.addEventListener('DOMContentLoaded', () => {
  const connectBtn = document.getElementById('admin-connect-wallet-btn');
  const fundBtn = document.getElementById('admin-fund-pm-btn');
  // Removed global per-share update controls (now per-card)
  const reserveBtn = document.getElementById('admin-update-reserve-btn');
  const reserveVal = document.getElementById('admin-reserve-bps');
  const reserveRes = document.getElementById('admin-reserve-result');
  const relistBtn = document.getElementById('admin-relist-all-btn');
  const relistRes = document.getElementById('admin-relist-result');
  // Removed global distribute/list handlers (now per-card)

  if (connectBtn) {
    connectBtn.addEventListener('click', async () => {
      try {
        const res = await web3Service.connectWallet();
        connectBtn.textContent = `Connected: ${res.account.slice(0,6)}...${res.account.slice(-4)}`;
        fundBtn.style.display = '';
      } catch (e) { alert(e?.message || 'Failed to connect wallet'); }
    });
  }

  if (fundBtn) {
    fundBtn.addEventListener('click', async () => {
      try {
        await web3Service.fundPropertyManager(0.2);
        alert('PropertyManager funded with 0.2 ETH');
      } catch (e) { alert(e?.data?.message || e?.message || 'Funding failed'); }
    });
  }

  if (reserveBtn && reserveVal) {
    reserveBtn.addEventListener('click', async () => {
      try {
        const reserveBps = Number(reserveVal.value);
        if (!Number.isFinite(reserveBps) || reserveBps < 0 || reserveBps > 5000) { alert('Reserve must be 0-5000 bps'); return; }
        const res = await apiService.request('/admin/liquidity-reserve', { method: 'POST', body: JSON.stringify({ reserveBps }) });
        reserveRes.textContent = res?.success ? `Reserve set to ${reserveBps} bps` : 'Failed to set reserve';
      } catch (e) { reserveRes.textContent = e?.details?.error || e?.message || 'Failed to update reserve'; }
    });
  }

  if (relistBtn) {
    relistBtn.addEventListener('click', async () => {
      try {
        relistBtn.disabled = true; relistBtn.textContent = 'Relisting...';
        const res = await apiService.request('/admin/relist-missing', { method: 'POST' });
        const ok = (res?.results || []).filter(r => r.status === 'relisted').length;
        relistRes.textContent = `Processed ${res?.count ?? 0}. Relisted: ${ok}.`;
        fetchAndRender();
      } catch (e) {
        relistRes.textContent = e?.details?.error || e?.message || 'Failed to relist';
      } finally {
        relistBtn.disabled = false; relistBtn.textContent = 'Relist All Missing';
      }
    });
  }

  // Transaction History
  async function loadAdminTransactions() {
    const list = document.getElementById('admin-transactions-list');
    const sel = document.getElementById('tx-type-filter');
    if (!list) return;
    list.textContent = 'Loading transactions...';
    try {
      const type = sel && sel.value ? sel.value : '';
      const q = type ? `?type=${encodeURIComponent(type)}` : '';
      const res = await apiService.request(`/admin/transactions${q}`);
      const items = res?.transactions || [];
      if (!items.length) { list.textContent = 'No transactions found.'; return; }
      list.innerHTML = items.map(t => {
        const when = t?.metadata?.timestamp ? new Date(t.metadata.timestamp).toLocaleString() : '';
        const amountEth = (() => { try { return (BigInt(t.financials?.amountInWei || '0') / 1000000000000000n) / 1000n; } catch { return null; }})();
        const amtStr = t.financials?.amountInWei ? `${Number(BigInt(t.financials.amountInWei) / 1000000000000000n)/1000} ETH` : '-';
        return `<div class="tx-row" style="padding:6px 0;border-bottom:1px dashed #333;">
          <div><strong>${t.type}</strong> · <span>${t.status}</span> · <code>${t.transactionHash.slice(0,10)}...</code></div>
          <div>Block ${t.blockNumber} · ${when} · Amount: ${amtStr}</div>
        </div>`;
      }).join('');
    } catch (e) {
      list.textContent = e?.details?.error || e?.message || 'Failed to load transactions';
    }
  }

  const refreshBtn = document.getElementById('admin-refresh-transactions');
  const typeSel = document.getElementById('tx-type-filter');
  if (refreshBtn) refreshBtn.addEventListener('click', loadAdminTransactions);
  if (typeSel) typeSel.addEventListener('change', loadAdminTransactions);
  // Auto-load on page open
  loadAdminTransactions();
});
