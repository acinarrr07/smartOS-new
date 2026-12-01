/*
 * Yemek yorumları (yemek detay sayfası).
 *  - Gönderim: Google Form'un formResponse adresine doğrudan POST (sayfadan ayrılmadan).
 *  - Gösterim: yanıt e-tablosunun yalnızca onaylı yorumları içeren, web'de yayınlanmış CSV sayfası.
 * Yorumlar onaylanmadan sitede görünmez. Ayarlar: js/config.js → SMG.config.comments
 */
window.SMG = window.SMG || {};

SMG.comments = (function () {
  const { t } = SMG.i18n;
  const esc = (s) => SMG.ui.esc(s);
  const MAX_TEXT = 500, MAX_NAME = 40, WAIT_MS = 30000;
  let cache = null;

  function cfg() {
    const c = SMG.config && SMG.config.comments;
    return c && c.formAction && c.csvUrl ? c : null;
  }

  // RFC 4180 uyumlu küçük CSV ayrıştırıcı (tırnak içinde virgül ve satır sonu desteklenir)
  function parseCSV(text) {
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (ch === '"') q = false;
        else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  // "01.12.2026 14:05:33" veya "12/1/2026 14:05:33" → Date (sıralama için)
  function parseStamp(s) {
    let m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/.exec(s || '');
    if (m) return new Date(+m[3], m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0));
    m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/.exec(s || '');
    if (m) return new Date(+m[3], m[1] - 1, +m[2], +(m[4] || 0), +(m[5] || 0));
    return null;
  }

  async function loadAll() {
    if (cache) return cache;
    const c = cfg();
    const r = await fetch(c.csvUrl + (c.csvUrl.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const rows = parseCSV(await r.text()).slice(1); // başlık satırı
    cache = rows
      .filter(x => x.length >= 4 && x[1] && x[3])
      .map((x, i) => ({ when: parseStamp(x[0]), stamp: x[0], dish: x[1].trim(), name: x[2].trim(), text: x[3].trim(), order: i }));
    return cache;
  }

  function fmtDate(c) {
    return c.when ? SMG.i18n.date(c.when, { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  }

  function listHTML(items) {
    if (!items.length) return `<p class="muted">${esc(t('cm.none'))}</p>`;
    return `<ul class="comment-list">${items.map(c => `
      <li class="comment"><div class="comment-head"><b>${esc(c.name || t('cm.anon'))}</b><span>${esc(fmtDate(c))}</span></div>
        <p>${esc(c.text)}</p></li>`).join('')}</ul>`;
  }

  function lastSent() { try { return +localStorage.getItem('smg.comment.last') || 0; } catch (e) { return 0; } }
  function markSent() { try { localStorage.setItem('smg.comment.last', String(Date.now())); } catch (e) { /* yok say */ } }

  function mount(el, slug) {
    const c = cfg();
    if (!el || !c || !slug) { if (el) el.innerHTML = ''; return; }
    el.innerHTML = `<section class="panel">
        <h2>${esc(t('cm.title'))}</h2>
        <p class="panel-sub">${esc(t('cm.sub'))}</p>
        <div id="cm-list"><p class="muted">${esc(t('cm.loading'))}</p></div>
        <form class="comment-form" id="cm-form" novalidate>
          <h3>${esc(t('cm.write'))}</h3>
          <label class="field"><span>${esc(t('cm.name'))}</span><input id="cm-name" maxlength="${MAX_NAME}" autocomplete="nickname"></label>
          <label class="field"><span>${esc(t('cm.text'))}</span><textarea id="cm-text" maxlength="${MAX_TEXT}" required></textarea>
            <small class="hint" id="cm-count">0 / ${MAX_TEXT}</small></label>
          <p class="hint">${esc(t('cm.privacy'))}</p>
          <p class="form-error" id="cm-err" role="alert" hidden></p>
          <div><button class="btn btn-primary" type="submit">${esc(t('cm.send'))}</button></div>
        </form>
        <div class="notice olive" id="cm-ok" hidden>${SMG.ui.ICON.check}<span>${esc(t('cm.thanks'))}</span></div>
      </section>`;

    loadAll()
      .then(all => {
        const mine = all.filter(x => x.dish === slug)
          .sort((a, b) => (b.when && a.when ? b.when - a.when : b.order - a.order));
        el.querySelector('#cm-list').innerHTML = listHTML(mine);
      })
      .catch(() => { el.querySelector('#cm-list').innerHTML = `<p class="muted">${esc(t('cm.loadError'))}</p>`; });

    const form = el.querySelector('#cm-form'), text = el.querySelector('#cm-text'), err = el.querySelector('#cm-err');
    text.addEventListener('input', () => { el.querySelector('#cm-count').textContent = `${text.value.length} / ${MAX_TEXT}`; });
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      err.hidden = true;
      const body = text.value.trim(), name = el.querySelector('#cm-name').value.trim().slice(0, MAX_NAME);
      if (body.length < 3) { err.textContent = t('cm.errEmpty'); err.hidden = false; text.focus(); return; }
      if (Date.now() - lastSent() < WAIT_MS) { err.textContent = t('cm.errWait'); err.hidden = false; return; }
      const btn = form.querySelector('button'); btn.disabled = true;
      const data = new URLSearchParams();
      data.set(c.fields.dish, slug);
      data.set(c.fields.name, name);
      data.set(c.fields.text, body.slice(0, MAX_TEXT));
      try {
        // no-cors: Google yanıtı okunamaz; ağ hatası yoksa gönderim tamamlanmıştır
        await fetch(c.formAction, { method: 'POST', mode: 'no-cors', body: data });
        markSent();
        form.hidden = true;
        el.querySelector('#cm-ok').hidden = false;
      } catch (e) {
        err.textContent = t('cm.errNetwork'); err.hidden = false; btn.disabled = false;
      }
    });
  }

  return { mount, parseCSV, parseStamp };
})();
