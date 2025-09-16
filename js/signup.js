document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('signup-form');
    form?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = document.getElementById('username').value.trim();
        const email = document.getElementById('email').value.trim();
        const phone = document.getElementById('phone').value.trim();
        const password = document.getElementById('password').value.trim();
        if (!username || !email || !phone || !password) {
            alert('Please fill in all fields.');
            return;
        }
        try {
            const res = await window.apiService.register({ username, email, phone, password });
            if (res?.success) {
                alert('Registration successful. Please log in.');
                window.location.href = 'login.html';
            } else {
                alert(res?.error || 'Registration failed.');
            }
        } catch (err) {
            alert(err?.details?.error || err.message || 'Registration failed');
        }
    });
});