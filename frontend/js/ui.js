/*
 * Ortak arayüz bileşenleri: üst bilgi, alt bilgi, yemek kartı, filtre çubuğu, grafikler.
 */
window.SMG = window.SMG || {};

SMG.ui = (function () {
  const { t } = SMG.i18n;
  const N = SMG.nutrition;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const ICON = {
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M5 12h14"/></svg>',
    arrowL: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>',
    arrowR: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M12 5l7 7-7 7"/></svg>',
    calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
    leaf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 4 13c0-6 6-9 16-9 0 10-3 16-9 16z"/><path d="M4 20c4-6 8-8 12-10"/></svg>',
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>'
  };

  const LOGO = '<svg class="brand-mark" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="19" fill="var(--accent)"/><circle cx="20" cy="20" r="12.5" fill="none" stroke="var(--accent-ink)" stroke-width="2" opacity=".9"/><path d="M14 22c2.5 4 9.5 4 12 0" fill="none" stroke="var(--accent-ink)" stroke-width="2.2" stroke-linecap="round"/><path d="M20 10.5c3 1.5 4 4.5 2.5 7.5-2.5-.5-4-3-2.5-7.5z" fill="var(--accent-ink)"/></svg>';

  /* ---------- Tema ---------- */
  function currentTheme() {
    const set = document.documentElement.getAttribute('data-theme');
    if (set) return set;
    return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  (function initTheme() {
    const saved = SMG.i18n.storageGet('smg.theme');
    if (saved === 'dark' || saved === 'light') document.documentElement.setAttribute('data-theme', saved);
  })();

  /* ---------- Üst / alt bilgi ---------- */
  function header(active) {
    const el = document.getElementById('site-header');
    const links = [['index.html', 'nav.today', 'today', ICON.home], ['week.html', 'nav.week', 'week', ICON.calendar], ['feedback.html', 'nav.feedback', 'feedback', ICON.chat]];
    const cur = k => (k === active ? ' aria-current="page"' : '');
    el.className = 'site-header';
    el.innerHTML = `
      <div class="container">
        <a class="brand" href="index.html">${LOGO}<span class="brand-name">Smart<em>OS</em></span></a>
        <nav class="nav" aria-label="Ana menü">${links.map(([h, k, id]) => `<a href="${h}"${cur(id)}>${esc(t(k))}</a>`).join('')}</nav>
        <div class="header-tools">
          <div class="lang-switch" role="group" aria-label="${esc(t('lang.label'))}">
            <button type="button" data-lang="tr" aria-pressed="${SMG.i18n.lang === 'tr'}">TR</button>
            <button type="button" data-lang="en" aria-pressed="${SMG.i18n.lang === 'en'}">EN</button>
          </div>
          <button type="button" class="icon-btn" id="theme-btn" aria-label="${esc(t('theme.toggle'))}" title="${esc(t('theme.toggle'))}">${currentTheme() === 'dark' ? ICON.sun : ICON.moon}</button>
        </div>
      </div>`;
    el.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => SMG.i18n.setLang(b.dataset.lang)));
    el.querySelector('#theme-btn').addEventListener('click', () => {
      const next = currentTheme() === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      SMG.i18n.storageSet('smg.theme', next);
      header(active);
    });

    let mob = document.querySelector('.mobile-nav');
    if (!mob) { mob = document.createElement('nav'); mob.className = 'mobile-nav'; document.body.appendChild(mob); }
    mob.setAttribute('aria-label', 'Ana menü');
    mob.innerHTML = links.map(([h, k, id, ic]) => `<a href="${h}"${cur(id)}>${ic}<span>${esc(t(k))}</span></a>`).join('');
  }

  // Veri durumu (api.getInfo sonucu); sayfalar açılışta setInfo ile bildirir
  let info = { mode: 'local', sample: true, stale: false };
  function setInfo(i) { info = i; }
  function dataStatusKey() { return info.mode === 'local' ? (info.sample ? 'footer.data.local' : 'footer.data.menu') : info.sample ? 'footer.data.sample' : 'footer.data.real'; }

  function footer() {
    const el = document.getElementById('site-footer');
    el.className = 'site-footer';
    el.innerHTML = `
      <div class="container">
        <p>${esc(t('footer.disclaimer'))}</p>
        <div class="footer-row">
          <span><strong>${esc(t('footer.project'))}</strong> · ${esc(t('site.university'))}</span>
          <span>${esc(t(dataStatusKey()))}</span>
        </div>
      </div>`;
  }

  // Veri durumu bildirimi: örnek veri ve/veya eski menü
  function sampleBanner() {
    const out = [];
    if (info.mode === 'local') out.push(`<div class="notice">${ICON.info}<span>${esc(t(info.sample ? 'sample.banner.local' : 'menu.banner'))}</span></div>`);
    else if (info.sample) out.push(`<div class="notice">${ICON.info}<span>${esc(t('sample.banner.server'))}</span></div>`);
    if (info.stale) out.push(`<div class="notice warn">${ICON.alert}<span>${esc(t('stale.banner'))}</span></div>`);
    return out.join('');
  }

  /* ---------- Yemek görseli ---------- */
  const CAT_PALETTE = {
    soup:            ['#f3c98b', '#d9822b', '#b4541f'],
    main:            ['#efc3a6', '#b44e2c', '#7a2f17'],
    vegetarian_main: ['#d8deb4', '#7d8f43', '#4d5b26'],
    side:            ['#f1e0b0', '#d5a54a', '#9b7023'],
    salad:           ['#cfe3c0', '#6fa053', '#3f6a2c'],
    dessert:         ['#f3dccd', '#e8c3a0', '#b07850'],
    other:           ['#e4dccd', '#a99a83', '#6e6250']
  };
  function hash(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }

  // Gerçek fotoğraf yoksa: açıkça "fotoğraf bekleniyor" diye etiketlenen illüstrasyon (yemeği temsil ettiği iddia edilmez)
  function placeholderSVG(dish) {
    const [bg, food, deep] = CAT_PALETTE[dish.category] || CAT_PALETTE.other;
    const bowl = dish.category === 'soup' || dish.category === 'dessert';
    const h = hash(dish.slug);
    const dots = Array.from({ length: 7 }, (_, i) => {
      const a = ((h >> (i * 3)) % 360) * Math.PI / 180, r = 18 + ((h >> i) % 36);
      return `<circle cx="${200 + Math.cos(a) * r}" cy="${(bowl ? 142 : 150) + Math.sin(a) * r * 0.55}" r="${3 + (i % 3) * 2}" fill="${deep}" opacity=".55"/>`;
    }).join('');
    const plate = bowl
      ? `<ellipse cx="200" cy="232" rx="118" ry="20" fill="#000" opacity=".12"/>
         <path d="M88 140 Q92 236 200 236 Q308 236 312 140 Z" fill="#fbf7f0"/>
         <path d="M88 140 Q92 236 200 236 Q308 236 312 140" fill="none" stroke="${deep}" stroke-opacity=".18" stroke-width="3"/>
         <ellipse cx="200" cy="140" rx="112" ry="30" fill="#fffdf9"/>
         <ellipse cx="200" cy="142" rx="98" ry="23" fill="${food}"/>`
      : `<ellipse cx="200" cy="232" rx="140" ry="22" fill="#000" opacity=".12"/>
         <ellipse cx="200" cy="160" rx="150" ry="70" fill="#fffdf9"/>
         <ellipse cx="200" cy="160" rx="122" ry="54" fill="none" stroke="${deep}" stroke-opacity=".12" stroke-width="2"/>
         <path d="M128 158 Q150 112 205 118 Q262 116 276 156 Q262 196 200 198 Q140 196 128 158Z" fill="${food}"/>`;
    return `<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${esc(t('card.photoPending'))}">
      <defs><radialGradient id="g${h}" cx="50%" cy="35%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
      <rect width="400" height="300" fill="${bg}"/><rect width="400" height="300" fill="url(#g${h})"/>
      <g opacity=".22" stroke="${deep}" stroke-width="1">${Array.from({ length: 9 }, (_, i) => `<line x1="${i * 50}" y1="0" x2="${i * 50 - 120}" y2="300"/>`).join('')}</g>
      ${plate}${dots}
    </svg>`;
  }

  function dishVisual(dish) {
    if (dish.photo && dish.photo.url) {
      const tag = (dish.photo.source === 'cafeteria' ? t('card.cafeteria') : t('card.representative'))
        + (dish.photo.aiEnhanced ? ' · ' + t('card.aiEnhanced') : '');
      return `<img src="${esc(dish.photo.url)}" alt="${esc(SMG.i18n.field(dish, 'name'))}" loading="lazy"><span class="photo-tag">${esc(tag)}</span>`;
    }
    return placeholderSVG(dish) + `<span class="photo-tag">${esc(t('card.photoPending'))}</span>`;
  }

  // Lisans gereği: fotoğrafı çeken, lisans ve kaynak bağlantısı (yalnızca kaynağı belli fotoğraflarda)
  function photoCredit(dish) {
    const p = dish.photo;
    if (!p || !p.credit) return '';
    const link = (href, text) => href ? `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(text)}</a>` : esc(text);
    return `<p class="photo-credit">${esc(t('photo.credit'))}: ${link(p.sourceUrl, p.credit)}${p.license ? ' · ' + link(p.licenseUrl, p.license) : ''}${p.sourceName ? ' · ' + esc(p.sourceName) : ''}</p>`;
  }

  /* ---------- Etiketler ---------- */
  function dietBadges(dish, opts = {}) {
    const c = dish.calc, out = [];
    if (dish.status === 'incomplete') out.push(`<span class="badge incomplete">${esc(t('card.incomplete'))}</span>`);
    if (c.diet.vegan) out.push(`<span class="badge vegan">${ICON.leaf}${esc(t('diet.vegan'))}</span>`);
    else if (c.diet.vegetarian) out.push(`<span class="badge vegetarian">${ICON.leaf}${esc(t('diet.vegetarian'))}</span>`);
    if (c.diet.glutenFreeVerified) out.push(`<span class="badge gluten">${esc(t('diet.glutenFree'))}</span>`);
    else if (c.diet.noGlutenIngredients) out.push(`<span class="badge gluten">${esc(t('diet.noGluten'))}</span>`);
    if (opts.full !== false) {
      if (c.highProtein) out.push(`<span class="badge protein">${esc(t('tag.highProtein'))}</span>`);
      if (c.lowKcal) out.push(`<span class="badge light">${esc(t('tag.lowKcal'))}</span>`);
    }
    if (opts.sample && dish.isSample) out.push(`<span class="badge sample">${esc(t('tag.sample'))}</span>`);
    return `<div class="badges">${out.join('')}</div>`;
  }

  function allergenLine(dish) {
    const c = dish.calc;
    if (!c.allergensKnown) return `<p class="card-alert">${ICON.info}<span>${esc(t('card.allergenUnknown'))}</span></p>`;
    if (!c.allergens.length) return `<p class="card-alert" style="color:var(--olive)">${ICON.check}<span>${esc(t('card.noAllergen'))}</span></p>`;
    const contains = c.allergens.filter(a => a.level === 'contains').map(a => SMG.i18n.allergen(a.code, true));
    const may = c.allergens.filter(a => a.level === 'may_contain').map(a => SMG.i18n.allergen(a.code, true));
    const parts = [];
    if (contains.length) parts.push(t('card.contains', { list: contains.join(', ') }));
    if (may.length) parts.push(t('card.mayContain', { list: may.join(', ') }));
    return `<p class="card-alert">${ICON.alert}<span>${esc(parts.join(' · '))}</span></p>`;
  }

  function macroStrip(calc) {
    const m = calc.macroEnergy; if (!m) return '';
    const tot = m.protein + m.carb + m.fat || 1;
    return `<div class="macro-strip" aria-hidden="true">
      <span style="width:${m.protein / tot * 100}%;background:var(--c-protein)"></span>
      <span style="width:${m.carb / tot * 100}%;background:var(--c-carb)"></span>
      <span style="width:${m.fat / tot * 100}%;background:var(--c-fat)"></span></div>`;
  }

  /* ---------- Yemek kartı ---------- */
  function card(dish, opts = {}) {
    const name = SMG.i18n.field(dish, 'name');
    const desc = SMG.i18n.field(dish, 'desc');
    const kcal = dish.calc.perServing.kcal;
    const tray = opts.tray ? `<button type="button" class="tray-toggle" data-tray="${esc(dish.slug)}" aria-pressed="${opts.inTray ? 'true' : 'false'}">${opts.inTray ? ICON.check : ICON.plus}<span>${esc(t(opts.inTray ? 'tray.in' : 'tray.add'))}</span></button>` : '';
    return `<article class="card rise${dish.status === 'incomplete' ? ' is-incomplete' : ''}" style="animation-delay:${(opts.index || 0) * 50}ms">
      <a class="card-link" href="dish.html?id=${encodeURIComponent(dish.slug)}" aria-label="${esc(t('card.open', { name }))}"></a>
      <div class="card-visual">${dishVisual(dish)}${opts.position ? `<span class="card-pos">${esc(t('cat.' + dish.category))}</span>` : ''}</div>
      <div class="card-body">
        ${opts.label ? `<span class="feature-label">${esc(opts.label)}</span>` : (opts.position ? '' : `<span class="card-cat">${esc(t('cat.' + dish.category))}</span>`)}
        <h3>${esc(name)}</h3>
        ${desc ? `<p class="card-desc">${esc(desc)}</p>` : ''}
        ${dietBadges(dish, { full: true })}
        ${allergenLine(dish)}
        ${macroStrip(dish.calc)}
        <div class="card-foot">
          <span class="kcal">${kcal != null ? SMG.i18n.num(Math.round(kcal)) + '<small>kcal</small>' : `<small style="margin:0">${esc(t('n.na'))}</small>`}</span>
          ${tray}
        </div>
      </div>
    </article>`;
  }

  function emptyState(text, action) {
    return `<div class="empty">${ICON.search}<p>${esc(text)}</p>${action || ''}</div>`;
  }

  /* ---------- Filtre çubuğu ---------- */
  const FILTERS = [
    ['vegan', 'filter.vegan', 'var(--olive)'], ['vegetarian', 'filter.vegetarian', 'var(--olive)'],
    ['glutenFree', 'filter.glutenFree', 'var(--warn)'], ['lowKcal', 'filter.lowKcal', 'var(--c-kcal)'],
    ['highProtein', 'filter.highProtein', 'var(--c-protein)'], ['allergenFree', 'filter.allergenFree', 'var(--danger)']
  ];
  const emptyFilters = () => ({ vegan: false, vegetarian: false, glutenFree: false, lowKcal: false, highProtein: false, allergenFree: false, exclude: [], q: '' });
  function loadFilters() {
    try { const v = JSON.parse(sessionStorage.getItem('smg.filters') || 'null'); if (v) return Object.assign(emptyFilters(), v); } catch (e) { /* yok say */ }
    return emptyFilters();
  }
  function saveFilters(f) { try { sessionStorage.setItem('smg.filters', JSON.stringify(f)); } catch (e) { /* yok say */ } }
  function activeCount(f) { return FILTERS.filter(([k]) => f[k]).length + f.exclude.length + (f.q ? 1 : 0); }

  /* mount: kapsayıcı; state: filtre nesnesi; onChange(state); opts.search: arama kutusu gösterilsin mi */
  function filterBar(mount, state, onChange, opts = {}) {
    function render() {
      const exN = state.exclude.length;
      mount.innerHTML = `
        ${opts.search ? `<label class="search${state.q ? ' has-value' : ''}">${ICON.search}
          <span class="visually-hidden">${esc(t('search.placeholder'))}</span>
          <input type="search" id="q" value="${esc(state.q)}" placeholder="${esc(t('search.placeholder'))}" autocomplete="off">
          <button type="button" class="clear" aria-label="${esc(t('search.clear'))}">${ICON.x}</button></label>` : ''}
        <div class="chips" role="group" aria-label="Filtreler">
          ${FILTERS.map(([k, key, col]) => `<button type="button" class="chip" data-f="${k}" aria-pressed="${state[k]}"><span class="dot" style="background:${col}"></span>${esc(t(key))}</button>`).join('')}
          <details class="exclude">
            <summary class="chip" aria-pressed="${exN > 0}">${ICON.minus.replace('<svg', '<svg width="14" height="14"')}${esc(exN ? t('filter.excludeN', { n: exN }) : t('filter.exclude'))}</summary>
            <div class="exclude-panel">
              ${N.ALLERGEN_CODES.map(c => `<label><input type="checkbox" value="${c}"${state.exclude.includes(c) ? ' checked' : ''}>${esc(SMG.i18n.allergen(c))}</label>`).join('')}
            </div>
          </details>
        </div>
        <p class="filter-note">${esc(t('filter.note', { low: N.THRESHOLDS.lowKcal, hp: N.THRESHOLDS.highProtein }))}</p>`;

      mount.querySelectorAll('[data-f]').forEach(b => b.addEventListener('click', () => {
        state[b.dataset.f] = !state[b.dataset.f];
        // Vegan seçilince vejetaryen gereksiz; tutarlılık için biri diğerini kapsar ama ikisi de seçilebilir
        changed(); render();
      }));
      const det = mount.querySelector('.exclude');
      // Paneli ekran içinde tut
      det.addEventListener('toggle', () => {
        if (!det.open) return;
        const p = det.querySelector('.exclude-panel');
        p.style.left = '0px';
        const r = p.getBoundingClientRect(), vw = document.documentElement.clientWidth;
        let shift = 0;
        if (r.right > vw - 16) shift = vw - 16 - r.right;
        if (r.left + shift < 16) shift = 16 - r.left;
        p.style.left = shift + 'px';
      });
      det.querySelectorAll('input').forEach(cb => cb.addEventListener('change', () => {
        state.exclude = [...det.querySelectorAll('input:checked')].map(x => x.value);
        changed();
        const s = det.querySelector('summary');
        const n = state.exclude.length;
        s.setAttribute('aria-pressed', n > 0);
        s.lastChild.textContent = n ? t('filter.excludeN', { n }) : t('filter.exclude');
      }));
      const q = mount.querySelector('#q');
      if (q) {
        q.addEventListener('input', () => { state.q = q.value.trim(); q.parentElement.classList.toggle('has-value', !!q.value); changed(); });
        mount.querySelector('.clear').addEventListener('click', () => { q.value = ''; state.q = ''; q.parentElement.classList.remove('has-value'); changed(); q.focus(); });
      }
    }
    function changed() { saveFilters(state); onChange(state); }
    // Açık alerjen panelini dışarı tıklayınca kapat
    document.addEventListener('click', e => {
      const det = mount.querySelector('.exclude');
      if (det && det.open && !det.contains(e.target)) det.open = false;
    });
    render();
    return { render, reset() { Object.assign(state, emptyFilters()); saveFilters(state); render(); onChange(state); } };
  }

  function filterStatus(shown, total, state) {
    if (!activeCount(state)) return '';
    return `<div class="filter-status"><span>${esc(t('filter.showing', { shown, total }))}</span><button type="button" class="link-btn" data-reset>${esc(t('filter.reset'))}</button></div>`;
  }

  /* ---------- Besin grafikleri ---------- */
  const NCOLOR = { kcal: 'var(--c-kcal)', protein: 'var(--c-protein)', carb: 'var(--c-carb)', fat: 'var(--c-fat)', fiber: 'var(--c-fiber)', salt: 'var(--c-salt)' };
  function fmtN(k, v) {
    if (v == null) return null;
    if (k === 'kcal') return SMG.i18n.num(Math.round(v));
    if (k === 'salt' && v < 0.1) return SMG.i18n.num(v, 2);
    return SMG.i18n.num(v, 1);
  }
  const unit = k => (k === 'kcal' ? 'kcal' : 'g');

  function nutrientBars(values, keys = N.KEYS) {
    return `<div class="nbars">${keys.map(k => {
      const v = values[k];
      if (v == null) return `<div class="nbar na"><div class="nbar-head"><b>${esc(t('n.' + k))}</b><span>${esc(t('n.na'))}</span></div><div class="nbar-track"></div></div>`;
      const pct = v / N.REFERENCE[k] * 100;
      return `<div class="nbar"><div class="nbar-head"><b>${esc(t('n.' + k))}</b><span>${fmtN(k, v)} ${unit(k)} · ${SMG.i18n.pct(pct)}</span></div>
        <div class="nbar-track" role="img" aria-label="${esc(t('n.ri', { p: Math.round(pct) }))}"><div class="nbar-fill" style="width:${Math.min(pct, 100)}%;background:${NCOLOR[k]}"></div></div></div>`;
    }).join('')}</div>`;
  }

  function macroDonut(calc) {
    const m = calc.macroEnergy, kcal = calc.perServing.kcal;
    if (!m || kcal == null) return '';
    const parts = [['protein', m.protein], ['carb', m.carb], ['fat', m.fat]];
    const tot = parts.reduce((s, p) => s + p[1], 0) || 1;
    const R = 52, C = 2 * Math.PI * R; let off = 0;
    const arcs = parts.map(([k, v]) => {
      const len = v / tot * C;
      const s = `<circle cx="75" cy="75" r="${R}" fill="none" stroke="${NCOLOR[k]}" stroke-width="18" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 75 75)"/>`;
      off += len; return s;
    }).join('');
    const legend = parts.map(([k, v]) => `<div><i style="background:${NCOLOR[k]}"></i>${esc(t('n.' + k))} <b>${SMG.i18n.pct(v / tot * 100)}</b></div>`).join('');
    return `<div class="energy-card">
      <svg class="donut" viewBox="0 0 150 150" role="img" aria-label="${esc(t('dish.energySplit'))}">
        <circle cx="75" cy="75" r="${R}" fill="none" stroke="var(--surface-3)" stroke-width="18"/>${arcs}
        <text x="75" y="74" text-anchor="middle" class="donut-center" font-size="28" font-weight="600" fill="var(--ink)">${SMG.i18n.num(Math.round(kcal))}</text>
        <text x="75" y="94" text-anchor="middle" font-size="12" fill="var(--ink-3)">kcal</text>
      </svg>
      <div class="legend"><b style="font-size:.8rem;color:var(--ink-3);text-transform:uppercase;letter-spacing:.08em">${esc(t('dish.energySplit'))}</b>${legend}</div>
    </div>`;
  }

  function nutrientCells(values) {
    return `<div class="nutri-grid">${N.KEYS.map(k => {
      const v = values[k];
      const pct = v != null ? Math.round(v / N.REFERENCE[k] * 100) : null;
      return `<div class="ncell"><span class="nlabel"><i style="background:${NCOLOR[k]}"></i>${esc(t('n.' + k))}</span>
        <span class="nval">${v != null ? fmtN(k, v) + `<small>${unit(k)}</small>` : `<small style="margin:0">${esc(t('n.na'))}</small>`}</span>
        <span class="nri">${pct != null ? esc(t('n.ri', { p: pct })) : '&nbsp;'}</span></div>`;
    }).join('')}</div>`;
  }

  return { esc, ICON, setInfo, header, footer, sampleBanner, dishVisual, photoCredit, dietBadges, allergenLine, card, emptyState,
    filterBar, filterStatus, loadFilters, emptyFilters, activeCount, nutrientBars, macroDonut, nutrientCells, fmtN };
})();
