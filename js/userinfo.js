document.addEventListener('DOMContentLoaded', async () => {
    try {
        const token = localStorage.getItem('authToken');
        if (!token) {
            window.location.href = 'login.html';
            return;
        }
        const res = await apiService.getCurrentUser();
        if (!res?.success || !res.user) {
            window.location.href = 'login.html';
            return;
        }
        const u = res.user;
        const name = u.profile?.firstName || u.username || 'User';
        const prefs = u.preferences ? `Currency: ${u.preferences.currency || 'USD'} \nNotifications: ${u.preferences.notifications ? 'On' : 'Off'}` : '—';

            const $ = (id) => document.getElementById(id);
        $('profile-name').textContent = name;
    const emailEl = document.getElementById('profile-email');
    const phoneEl = document.getElementById('profile-phone');
    const joinedEl = document.getElementById('profile-joined');
    if (emailEl) emailEl.textContent = `Email: ${u.email}`;
    if (phoneEl) phoneEl.textContent = `Phone: ${u.profile?.phone || '-'}`;
    if (joinedEl) joinedEl.textContent = u.createdAt ? `Joined: ${new Date(u.createdAt).toLocaleDateString()}` : '';
        $('profile-role').textContent = `Role: ${u.role || 'user'}`;
        $('profile-preferences').textContent = prefs;

            // Pre-fill form
            $('firstName').value = u.profile?.firstName || '';
            $('lastName').value = u.profile?.lastName || '';
            $('phone').value = u.profile?.phone || '';
            $('currency').value = u.preferences?.currency || 'USD';
            $('notifications').value = String(!!u.preferences?.notifications);

            // Save handler
            const form = $('profile-form');
            form?.addEventListener('submit', async (e) => {
                e.preventDefault();
                try {
                    const payload = {
                        profile: {
                            firstName: $('firstName').value.trim(),
                            lastName: $('lastName').value.trim(),
                            phone: $('phone').value.trim()
                        },
                        preferences: {
                            currency: $('currency').value,
                            notifications: $('notifications').value === 'true'
                        }
                    };
                    const updated = await apiService.updateProfile(payload);
                    if (updated?.success) {
                        alert('Profile updated');
                    }
                } catch (err) {
                    console.error('Update failed:', err);
                    alert(err?.details?.error || err.message || 'Update failed');
                }
            });

            // Transactions: try to load via API if available, else show placeholder
            const txList = document.getElementById('tx-list');
            try {
                if (apiService.getUserTransactions) {
                    const hist = await apiService.getUserTransactions({ limit: 10 });
                    const items = hist?.transactions || hist?.data || [];
                    if (items.length) {
                        txList.innerHTML = items.map(tx => `<div class="tx-row"><span>${tx.type || tx.action || 'Tx'}</span><span>${tx.amount || ''}</span><span>${tx.date ? new Date(tx.date).toLocaleString() : ''}</span></div>`).join('');
                    } else {
                        txList.textContent = 'No transactions yet.';
                    }
                } else {
                    txList.textContent = 'No transactions yet.';
                }
            } catch (e) {
                txList.textContent = 'Failed to load transactions.';
            }
    } catch (err) {
        console.error('Profile load failed:', err);
        window.location.href = 'login.html';
    }
});