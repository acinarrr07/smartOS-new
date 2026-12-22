/* Ana sayfa: günün menüsü, tepsi özeti, arama, filtreler, öne çıkanlar */
(function () {
  const { t } = SMG.i18n;
  const ui = SMG.ui, N = SMG.nutrition;
  const filters = ui.loadFilters();
  let menu, dishes, today, isWeekend, tray, stale;

  function isToday() { return today && today.date === SMG.api.iso(new Date()); }
  function trayKey() { return 'smg.tray.' + today.date; }
  function loadTray() {
    try { const v = JSON.parse(sessionStorage.getItem(trayKey()) || 'null'); if (Array.isArray(v)) return new Set(v); } catch (e) { /* yok say */ }
    return new Set(today.items.map(i => i.dish.slug)); // varsayılan: tüm menü
  }
  function saveTray() { try { sessionStorage.setItem(trayKey(), JSON.stringify([...tray])); } catch (e) { /* yok say */ } }

  function featured() {
    const week = [...new Map(menu.days.flatMap(d => d.items.map(i => [i.dish.slug, i.dish]))).values()];
    const mains = week.filter(d => (d.category === 'main' || d.category === 'vegetarian_main') && d.calc.complete);
    const out = [];
    const prot = [...mains].sort((a, b) => b.calc.perServing.protein - a.calc.perServing.protein)[0];
    if (prot) out.push([prot, t('feat.protein')]);
    const light = [...mains].filter(d => d !== prot).sort((a, b) => a.calc.perServing.kcal - b.calc.perServing.kcal)[0];
    if (light) out.push([light, t('feat.light')]);
    const vegan = week.filter(d => d.calc.diet.vegan && !out.some(o => o[0] === d) && (d.category === 'main' || d.category === 'vegetarian_main'))[0];
    if (vegan) out.push([vegan, t('feat.vegan')]);
    return out;
  }

  function render() {
    const main = document.getElementById('main');
    const dateStr = SMG.i18n.date(new Date(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const feats = featured(); // hesaplanmış verisi olmayan menüde boş kalır → bölüm gizlenir
    main.innerHTML = `
      <section class="hero">
        <div class="hero-top rise">
          <span class="eyebrow">${ui.esc(t('site.tagline'))}</span>
          <h1>${isWeekend ? t('home.weekend.title') : t('home.title')}</h1>
          <div class="hero-meta">
            <span>${ui.ICON.calendar}${ui.esc(dateStr)}</span>
            <span>${ui.ICON.pin}${ui.esc(t('site.university'))}</span>
          </div>
          ${isWeekend ? `<p class="muted">${ui.esc(t(stale ? 'home.weekend.stale' : 'home.weekend.text'))}</p>` : (!isToday() ? `<p class="muted">${ui.esc(t('home.noMenuToday'))}</p>` : '')}
          <div class="hero-actions"><a class="btn btn-primary" href="week.html">${ui.ICON.calendar}${ui.esc(t('home.toWeek'))}</a></div>
        </div>
        ${ui.sampleBanner()}
        <div class="toolbar" id="toolbar"></div>
      </section>
      <section class="section" id="search-section" hidden>
        <div class="section-head"><div><h2>${ui.esc(t('home.searchResults'))}</h2><p>${ui.esc(t('home.searchSub'))}</p></div></div>
        <div id="search-results"></div>
      </section>
      <section class="section">
        <div class="section-head"><div><h2>${ui.esc(isToday() ? t('home.todayMenu') : t('home.dayMenu', { day: SMG.i18n.date(SMG.api.parseISO(today.date), { weekday: 'long', day: 'numeric', month: 'long' }) }))}</h2><p>${ui.esc(t('home.todaySub'))}</p></div></div>
        <div class="today-layout">
          <div><div id="today-status"></div><div class="grid" id="today-grid"></div></div>
          <aside class="tray" id="tray" aria-live="polite"></aside>
        </div>
      </section>
      ${feats.length ? `<section class="section">
        <div class="section-head"><div><h2>${ui.esc(t('home.featured'))}</h2><p>${ui.esc(t('home.featuredSub'))}</p></div></div>
        <div class="featured">${feats.map(([d, label], i) => ui.card(d, { label, index: i })).join('')}</div>
      </section>` : ''}`;

    bar = ui.filterBar(document.getElementById('toolbar'), filters, update, { search: true });
    update();
  }

  let bar;
  // Tek seferlik olay dinleyicisi (dil değişince yeniden render edilse de çoğalmaz)
  document.getElementById('main').addEventListener('click', e => {
    if (e.target.closest('[data-reset]')) bar.reset();
    const tb = e.target.closest('[data-tray]');
    if (tb) {
      const s = tb.dataset.tray;
      tray.has(s) ? tray.delete(s) : tray.add(s);
      const on = tray.has(s);
      tb.setAttribute('aria-pressed', on);
      tb.innerHTML = (on ? ui.ICON.check : ui.ICON.plus) + `<span>${ui.esc(t(on ? 'tray.in' : 'tray.add'))}</span>`;
      saveTray(); renderTray();
    }
  });

  function renderToday() {
    const items = today.items.filter(i => N.matches(i.dish, i.dish.calc, filters));
    document.getElementById('today-status').innerHTML = ui.filterStatus(items.length, today.items.length, filters)
      .replace('class="filter-status"', 'class="filter-status" style="margin-bottom:14px"');
    document.getElementById('today-grid').innerHTML = items.length
      ? items.map((i, idx) => ui.card(i.dish, { tray: true, inTray: tray.has(i.dish.slug), position: true, index: idx })).join('')
      : ui.emptyState(t('filter.none'), `<button type="button" class="btn btn-ghost btn-sm" data-reset>${ui.esc(t('filter.reset'))}</button>`);
    document.getElementById('today-grid').style.display = items.length ? '' : 'block';
  }

  function renderTray() {
    const chosen = today.items.filter(i => tray.has(i.dish.slug)).map(i => i.dish);
    const sum = N.sumTotals(chosen.map(d => d.calc));
    const el = document.getElementById('tray');
    el.innerHTML = `
      <div><h3>${ui.esc(t('tray.title'))}</h3><p class="tray-sub" style="margin-top:4px">${ui.esc(t('tray.sub'))}</p></div>
      ${chosen.length && !sum.counted ? `
        <div class="notice warn small">${ui.ICON.alert}<span>${ui.esc(t('tray.noData'))}</span></div>`
      : chosen.length ? `
        <div class="tray-total"><strong>${SMG.i18n.num(Math.round(sum.totals.kcal))}</strong><span class="muted">kcal · ${ui.esc(t('tray.items', { n: sum.counted }))}</span></div>
        ${ui.nutrientBars(sum.totals, ['protein', 'carb', 'fat', 'fiber', 'salt'])}
        ${sum.skipped ? `<div class="notice warn small">${ui.ICON.alert}<span>${ui.esc(t('tray.skipped', { n: sum.skipped }))}</span></div>` : ''}
        <p class="tray-sub">${ui.esc(t('tray.ri'))}</p>`
      : `<p class="muted">${ui.esc(t('tray.empty'))}</p>`}`;
  }

  function renderSearch() {
    const sec = document.getElementById('search-section');
    if (!filters.q) { sec.hidden = true; return; }
    sec.hidden = false;
    const res = dishes.filter(d => N.matches(d, d.calc, filters));
    document.getElementById('search-results').innerHTML = res.length
      ? `<div class="grid">${res.map((d, i) => ui.card(d, { index: i })).join('')}</div>`
      : ui.emptyState(t('filter.none'));
  }

  function update() { renderSearch(); renderToday(); renderTray(); }

  function boot() {
    ui.header('today'); ui.footer(); render();
  }

  function bootEmpty(key) {
    ui.header('today'); ui.footer();
    document.getElementById('main').innerHTML = `<section class="hero"><div class="hero-top"><span class="eyebrow">${ui.esc(t('site.tagline'))}</span>
      <h1>${t('home.title')}</h1></div>${ui.sampleBanner()}</section><div class="section">${ui.emptyState(t(key))}</div>`;
  }

  Promise.all([SMG.api.getWeekMenu(), SMG.api.getDishes(), SMG.api.getInfo()]).then(([m, ds, info]) => {
    ui.setInfo(info);
    menu = m; dishes = ds || []; stale = info.stale;
    if (!menu) { bootEmpty('menu.none'); SMG.i18n.onChange(() => bootEmpty('menu.none')); return; }
    const wd = new Date().getDay();
    isWeekend = wd === 0 || wd === 6;
    today = menu.days.find(d => d.date === SMG.api.iso(new Date()));
    // Hafta sonu → gelecek Pazartesi; hafta içi ama menüde yoksa (eski menü) → menünün ilk günü
    if (!today) today = menu.days.find(d => d.items.length) || menu.days[0];
    tray = loadTray();
    boot();
    SMG.i18n.onChange(boot);
  }).catch(err => {
    console.error(err);
    bootEmpty('error.load');
  });
})();
