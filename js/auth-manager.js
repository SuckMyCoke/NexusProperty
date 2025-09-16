// Handles login/register flows against the backend API
(function() {
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');

  function toast(msg) {
    alert(msg);
  }

  if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('reg-name')?.value?.trim();
      const email = document.getElementById('reg-email')?.value?.trim();
      const password = document.getElementById('reg-password')?.value;
      const confirm = document.getElementById('reg-confirm')?.value;
  const selectedRole = document.getElementById('reg-role')?.value || 'user';
  const role = selectedRole === 'admin' ? 'admin' : 'user';

      if (!name || !email || !password) return toast('Please fill in all fields');
      if (password !== confirm) return toast('Passwords do not match');

      try {
        const res = await apiService.register({ username: name, email, password, role });
        if (res.success) {
          toast('Registration successful. Please login.');
          showForm('login');
        }
      } catch (err) {
        toast(err.message || 'Registration failed');
      }
    });
  }

  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = loginForm.querySelector("input[type='email']")?.value?.trim();
      const password = loginForm.querySelector("input[type='password']")?.value;

      if (!email || !password) return toast('Please enter email and password');

      try {
        // enhanced-server expects identifier for email/username
        const res = await apiService.login({ identifier: email, password });
        if (res.success) {
          toast('Login successful');
          const role = res.user?.role || 'user';
          if (role === 'admin') {
            window.location.href = 'admin.html';
          } else {
            window.location.href = 'NexusPlay.html';
          }
        }
      } catch (err) {
        toast(err.message || 'Login failed');
      }
    });
  }
})();
