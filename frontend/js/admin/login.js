/* Yönetici girişi */
(function () {
  document.getElementById('brand').innerHTML =
    '<svg width="34" height="34" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="19" fill="var(--accent)"/><path d="M14 22c2.5 4 9.5 4 12 0" fill="none" stroke="var(--accent-ink)" stroke-width="2.2" stroke-linecap="round"/></svg>' +
    '<span><span class="brand-name">Smart<em>OS</em></span><small>Yönetici paneli</small></span>';

  if (location.protocol === 'file:') {
    const e = document.getElementById('err');
    e.textContent = 'Yönetici paneli yalnızca sunucu çalışırken kullanılabilir (http://localhost:8000/admin/).';
    e.hidden = false;
    document.querySelector('#login button').disabled = true;
    return;
  }
  // Zaten giriş yapılmışsa panele geç
  fetch('/api/admin/me', { credentials: 'same-origin' }).then(r => { if (r.ok) location.replace('index.html'); }).catch(() => {});

  const form = document.getElementById('login');
  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    const err = document.getElementById('err'), btn = form.querySelector('button');
    const username = document.getElementById('u').value.trim(), password = document.getElementById('p').value;
    if (!username || !password) { err.textContent = 'Kullanıcı adı ve parola gerekli.'; err.hidden = false; return; }
    btn.disabled = true; err.hidden = true;
    try {
      const r = await fetch('/api/admin/login', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      if (r.ok) { location.replace('index.html'); return; }
      const j = await r.json().catch(() => ({}));
      err.textContent = typeof j.detail === 'string' ? j.detail : 'Giriş başarısız.';
    } catch (e) {
      err.textContent = 'Sunucuya ulaşılamadı.';
    }
    err.hidden = false; btn.disabled = false;
    document.getElementById('p').value = '';
  });
})();
