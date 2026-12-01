/* Haftalık menü: Pazartesi–Cuma sekmeleri, filtreler, günlük toplam */
(function () {
  const { t } = SMG.i18n;
  const ui = SMG.ui, N = SMG.nutrition;
  const filters = ui.loadFilters();
  let menu, sel = 0, bar;
  const todayISO = SMG.api.iso(new Date());

  function dayIndexFromHash() {
    const h = decodeURIComponent(location.hash.slice(1));
    const i = menu.days.findIndex(d => d.date === h);
    if (i >= 0) return i;
    const ti = menu.days.findIndex(d => d.date === todayISO);
    return ti >= 0 ? ti : 0;
  }

  function render() {
    const main = document.getElementById('main');
    const s = SMG.api.parseISO(menu.weekStart), e = SMG.api.parseISO(menu.weekEnd);
    const range = t('week.range', {
      start: SMG.i18n.date(s, { day: 'numeric', month: 'long' }),
      end: SMG.i18n.date(e, { day: 'numeric', month: 'long', year: 'numeric' })
    });
    main.innerHTML = `
      <section class="hero">
        <div class="hero-top rise">
          <span class="eyebrow">${ui.esc(t('site.university'))}</span>
          <h1>${t('week.title')}</h1>
          <div class="hero-meta"><span>${ui.ICON.calendar}${ui.esc(range)}</span></div>
        </div>
        ${ui.sampleBanner()}
      </section>
      <div class="day-tabs" role="tablist" aria-label="${ui.esc(t('nav.week'))}">
        ${menu.days.map((d, i) => {
          const dt = SMG.api.parseISO(d.date);
          return `<button type="button" class="day-tab" role="tab" id="tab-${i}" aria-controls="day-panel" aria-selected="${i === sel}" tabindex="${i === sel ? 0 : -1}" data-day="${i}">
            <span class="dname"><span class="dname-long">${ui.esc(SMG.i18n.date(dt, { weekday: 'long' }))}</span><span class="dname-short">${ui.esc(SMG.i18n.date(dt, { weekday: 'short' }))}</span></span>
            <span class="ddate">${ui.esc(SMG.i18n.date(dt, { day: 'numeric', month: 'short' }))}</span>
            <span class="dtoday">${d.date === todayISO ? ui.esc(t('week.today')) : ''}</span>
          </button>`;
        }).join('')}
      </div>
      <div class="toolbar" id="toolbar" style="margin-bottom:24px"></div>
      <section id="day-panel" role="tabpanel" aria-labelledby="tab-${sel}">
        <div class="day-summary" id="day-summary"></div>
        <div id="day-status"></div>
        <div class="grid" id="day-grid"></div>
      </section>`;

    bar = ui.filterBar(document.getElementById('toolbar'), filters, renderDay, { search: true });
    const tabs = [...main.querySelectorAll('.day-tab')];
    tabs.forEach(b => {
      b.addEventListener('click', () => select(+b.dataset.day));
      b.addEventListener('keydown', ev => {
        const k = ev.key;
        if (k === 'ArrowRight' || k === 'ArrowLeft' || k === 'Home' || k === 'End') {
          ev.preventDefault();
          const n = k === 'Home' ? 0 : k === 'End' ? tabs.length - 1 : (sel + (k === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
          select(n); tabs[n].focus();
        }
      });
    });
    renderDay();
  }

  function select(i) {
    sel = i;
    history.replaceState(null, '', '#' + menu.days[i].date);
    document.querySelectorAll('.day-tab').forEach((b, j) => {
      b.setAttribute('aria-selected', j === i); b.tabIndex = j === i ? 0 : -1;
    });
    document.getElementById('day-panel').setAttribute('aria-labelledby', 'tab-' + i);
    renderDay();
  }

  function renderDay() {
    const day = menu.days[sel];
    const all = day.items.map(i => i.dish);
    const sum = N.sumTotals(all.map(d => d.calc));
    const kcalTxt = !sum.counted ? t('week.dayNoData')
      : sum.skipped ? t('week.dayKcalPartial', { kcal: SMG.i18n.num(Math.round(sum.totals.kcal)), n: sum.skipped })
      : t('week.dayKcal', { kcal: SMG.i18n.num(Math.round(sum.totals.kcal)) });
    const dt = SMG.api.parseISO(day.date);
    document.getElementById('day-summary').innerHTML = `
      <h2 style="margin-right:auto">${ui.esc(SMG.i18n.date(dt, { weekday: 'long', day: 'numeric', month: 'long' }))}</h2>
      <span>${ui.esc(kcalTxt)}</span>
      <span class="day-nav">
        <button type="button" class="icon-btn" data-step="-1" aria-label="${ui.esc(t('week.prev'))}"${sel === 0 ? ' disabled' : ''}>${ui.ICON.arrowL}</button>
        <button type="button" class="icon-btn" data-step="1" aria-label="${ui.esc(t('week.next'))}"${sel === menu.days.length - 1 ? ' disabled' : ''}>${ui.ICON.arrowR}</button>
      </span>`;
    const items = day.items.filter(i => N.matches(i.dish, i.dish.calc, filters));
    document.getElementById('day-status').innerHTML = ui.filterStatus(items.length, day.items.length, filters)
      .replace('class="filter-status"', 'class="filter-status" style="margin-bottom:14px"');
    const grid = document.getElementById('day-grid');
    grid.style.display = items.length ? '' : 'block';
    grid.innerHTML = items.length
      ? items.map((i, idx) => ui.card(i.dish, { position: true, index: idx })).join('')
      : ui.emptyState(t('filter.none'), `<button type="button" class="btn btn-ghost btn-sm" data-reset>${ui.esc(t('filter.reset'))}</button>`);
  }

  document.getElementById('main').addEventListener('click', e => {
    if (e.target.closest('[data-reset]')) bar.reset();
    const st = e.target.closest('[data-step]');
    if (st && !st.disabled) select(Math.max(0, Math.min(menu.days.length - 1, sel + +st.dataset.step)));
  });

  function boot() { ui.header('week'); ui.footer(); render(); }

  function bootEmpty(key) {
    ui.header('week'); ui.footer();
    document.getElementById('main').innerHTML = `<section class="hero"><div class="hero-top"><span class="eyebrow">${ui.esc(t('site.university'))}</span>
      <h1>${t('week.title')}</h1></div>${ui.sampleBanner()}</section><div class="section">${ui.emptyState(t(key))}</div>`;
  }

  Promise.all([SMG.api.getWeekMenu(), SMG.api.getInfo()]).then(([m, info]) => {
    ui.setInfo(info);
    if (!m) { bootEmpty('menu.none'); SMG.i18n.onChange(() => bootEmpty('menu.none')); return; }
    menu = m; sel = dayIndexFromHash();
    boot();
    SMG.i18n.onChange(boot);
    window.addEventListener('hashchange', () => { const i = dayIndexFromHash(); if (i !== sel) select(i); });
  }).catch(err => { console.error(err); bootEmpty('error.load'); });
})();
