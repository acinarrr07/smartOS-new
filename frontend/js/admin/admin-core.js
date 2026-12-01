/* Yönetici paneli çekirdeği: API istemcisi, yardımcılar, yönlendirme, kenar menü */
window.ADM = (function () {
  const esc = SMG.ui.esc, ICON = SMG.ui.ICON;
  let me = null;

  /* ---------- API ---------- */
  function errText(j, status) {
    const d = j && j.detail;
    if (typeof d === 'string') return d;
    if (d && d.message) return d.message;
    if (Array.isArray(d)) return d.map(e => (e.loc ? e.loc.slice(1).join('.') + ': ' : '') + e.msg).join(' · ');
    return 'İşlem başarısız (HTTP ' + status + ')';
  }
  async function api(method, path, body, contentType) {
    const opt = { method, credentials: 'same-origin', headers: {} };
    if (body !== undefined) {
      if (contentType) { opt.headers['Content-Type'] = contentType; opt.body = body; }
      else { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    }
    let r;
    try { r = await fetch('/api/admin' + path, opt); } catch (e) { throw new Error('Sunucuya ulaşılamadı'); }
    if (r.status === 401) { location.replace('login.html'); throw new Error('Oturum gerekli'); }
    const isJson = (r.headers.get('content-type') || '').includes('json');
    if (!r.ok) throw new Error(errText(isJson ? await r.json().catch(() => null) : null, r.status));
    return isJson ? r.json() : r;
  }
  const get = p => api('GET', p);
  const post = (p, b, ct) => api('POST', p, b, ct);
  const put = (p, b) => api('PUT', p, b);
  const del = p => api('DELETE', p);

  async function download(method, path, fallbackName) {
    const r = await api(method, path);
    const blob = await r.blob();
    const cd = r.headers.get('content-disposition') || '';
    const m = cd.match(/filename="?([^";]+)"?/);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = m ? m[1] : fallbackName;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  /* ---------- Yardımcılar ---------- */
  function toast(msg, err) {
    const el = document.createElement('div');
    el.className = 'toast' + (err ? ' err' : '');
    el.textContent = msg;
    document.getElementById('toasts').appendChild(el);
    setTimeout(() => el.remove(), err ? 7000 : 3500);
  }
  const STATUS_TR = {
    incomplete: 'Eksik veri', review: 'Kontrol bekliyor', approved: 'Onaylı', archived: 'Arşiv',
    published: 'Yayında', needs_review: 'Kontrol gerekli', fetched: 'Alındı', parsed: 'Ayrıştırıldı', failed: 'Hata',
    success: 'Başarılı', unchanged: 'Değişiklik yok', skipped: 'Atlandı', error: 'Hata', running: 'Çalışıyor',
    exact: 'Eşleşti', suggested: 'Öneri', confirmed: 'Onaylandı', new_dish: 'Yeni yemek', unmatched: 'Eşleşmedi'
  };
  const st = s => `<span class="st ${esc(s)}">${esc(STATUS_TR[s] || s)}</span>`;
  const CAT = ['soup', 'main', 'vegetarian_main', 'side', 'salad', 'dessert', 'drink', 'bread', 'other'];
  // Panel her zaman Türkçe (site dili tercihinden bağımsız)
  const CAT_TR = { soup: 'Çorba', main: 'Ana yemek', vegetarian_main: 'Etsiz ana yemek', side: 'Yardımcı yemek',
    salad: 'Salata & meze', dessert: 'Tatlı', drink: 'İçecek', bread: 'Ekmek', other: 'Diğer' };
  const catName = c => CAT_TR[c] || c;
  const SOURCE_TR = { obs: 'OBS', manual_upload: 'Manuel yükleme', sample: 'Örnek' };
  const MISSING_TR = { photo: 'Fotoğraf', ingredients: 'Malzeme', recipe: 'Tarif', nutrition: 'Besin', allergens: 'Alerjen', translation: 'İngilizce' };
  const fmtDate = s => s ? new Date(s.length <= 10 ? s + 'T00:00:00' : s).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
  const fmtTime = s => s ? new Date(s).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
  const numOrNull = v => (v === '' || v == null) ? null : Number(String(v).replace(',', '.'));
  const intOrNull = v => (v === '' || v == null) ? null : parseInt(v, 10);
  const strOrNull = v => { const s = (v || '').trim(); return s ? s : null; };

  function head(title, sub, actions) {
    return `<div class="admin-head"><div><h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</div>${actions ? `<div class="admin-actions">${actions}</div>` : ''}</div>`;
  }

  /* ---------- Kenar menü ---------- */
  const NAV = [
    ['overview', 'Genel bakış'], ['missing', 'Eksik veriler'], ['dishes', 'Yemekler'], ['ingredients', 'Malzemeler'],
    ['menus', 'Menüler'], ['feedback', 'Anket sonuçları'], ['system', 'Sistem ve OBS']
  ];
  let counts = {};
  function side(active) {
    document.getElementById('side').innerHTML = `
      <a class="admin-brand" href="#/overview">
        <svg width="34" height="34" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="19" fill="var(--accent)"/><path d="M14 22c2.5 4 9.5 4 12 0" fill="none" stroke="var(--accent-ink)" stroke-width="2.2" stroke-linecap="round"/></svg>
        <span><span class="brand-name">Smart<em>OS</em></span><small>Yönetici paneli</small></span>
      </a>
      <nav class="admin-nav" aria-label="Yönetici menüsü">
        ${NAV.map(([k, label]) => `<a href="#/${k}"${k === active ? ' aria-current="page"' : ''}>${esc(label)}${counts[k] ? `<span class="count">${counts[k]}</span>` : ''}</a>`).join('')}
      </nav>
      <div class="admin-user">
        <span>Giriş: <b>${esc(me ? me.username : '')}</b></span>
        <a class="btn btn-ghost btn-sm" href="../index.html" target="_blank" rel="noopener">Siteyi aç</a>
        <button class="btn btn-ghost btn-sm" type="button" id="logout">Çıkış yap</button>
      </div>`;
    document.getElementById('logout').addEventListener('click', async () => {
      try { await post('/logout', {}); } catch (e) { /* yine de çık */ }
      location.replace('login.html');
    });
  }
  function setCounts(c) { counts = c; }

  /* ---------- Yönlendirme ---------- */
  const routes = {};
  function route(name, fn) { routes[name] = fn; }
  async function render() {
    const parts = (location.hash.replace(/^#\/?/, '') || 'overview').split('/');
    const name = parts[0], arg = parts[1];
    const navKey = { dish: 'dishes', ingredient: 'ingredients', menu: 'menus' }[name] || name;
    side(navKey);
    const view = document.getElementById('view');
    const fn = routes[name];
    if (!fn) { view.innerHTML = head('Sayfa bulunamadı') + `<a class="btn btn-ghost" href="#/overview">Genel bakış</a>`; return; }
    view.innerHTML = '<p class="loading">Yükleniyor…</p>';
    try { await fn(view, arg); window.scrollTo({ top: 0 }); }
    catch (e) { view.innerHTML = head('Bir sorun oluştu') + `<div class="notice danger">${ICON.alert}<span>${esc(e.message)}</span></div>`; }
  }

  async function boot() {
    if (location.protocol === 'file:') { location.replace('login.html'); return; }
    try { me = await get('/me'); } catch (e) { return; }
    window.addEventListener('hashchange', render);
    render();
  }
  document.addEventListener('DOMContentLoaded', boot);

  return { api, get, post, put, del, download, toast, st, esc, ICON, CAT, catName, SOURCE_TR, MISSING_TR, STATUS_TR,
    fmtDate, fmtTime, numOrNull, intOrNull, strOrNull, head, route, render, setCounts };
})();
