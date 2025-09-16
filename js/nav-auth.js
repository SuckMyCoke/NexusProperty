function renderNavAuth() {
  const navs = document.querySelectorAll('nav, .navbar');
  const user = window.apiService?.getCurrentUserLocal?.() || null;
  const makeProfileLink = () => {
    const li = document.createElement('li');
    const label = user?.username ? `Profile (${user.username})` : 'Profile';
    li.innerHTML = `<a href="userinfo.html" id="nav-profile-link">${label}</a>`;
    return li;
  };
  const makeLoginLink = () => {
    const li = document.createElement('li');
    li.innerHTML = '<a href="login.html" id="nav-login-link">Login</a>';
    return li;
  };
  const makeLogoutLink = () => {
    const li = document.createElement('li');
    li.innerHTML = '<a href="#" id="nav-logout-link">Logout</a>';
    return li;
  };
  const makeAdminLink = () => {
    const li = document.createElement('li');
    li.innerHTML = '<a href="admin.html" id="nav-admin-link">Admin</a>';
    return li;
  };

  navs.forEach(nav => {
    const ul = nav.querySelector('ul');
    if (!ul) return;
  const selectors = ['#nav-profile-link', '#nav-login-link', '#nav-logout-link', '#nav-admin-link', 'a[href$="login.html"]', 'a[href$="userinfo.html"]', 'a[href$="admin.html"]'];
    selectors.forEach(sel => {
      ul.querySelectorAll(sel).forEach(a => {
        const li = a.closest('li');
        (li || a).remove();
      });
    });
    if (user) {
      ul.appendChild(makeProfileLink());
      if (user.role === 'admin') ul.appendChild(makeAdminLink());
      ul.appendChild(makeLogoutLink());
    } else {
      ul.appendChild(makeLoginLink());
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  try {
    renderNavAuth();
    // Re-render on auth-changed or cross-tab updates
    window.addEventListener('auth-changed', renderNavAuth);
    window.addEventListener('storage', (e) => {
      if (e.key === 'authToken' || e.key === 'user') renderNavAuth();
    });
    document.addEventListener('click', (e) => {
      const target = e.target;
      if (target && target.id === 'nav-logout-link') {
        e.preventDefault();
        window.apiService?.clearAuth?.();
        window.location.href = 'login.html';
      }
    });
  } catch (err) {
    console.warn('nav-auth init failed:', err);
  }
});
