/* Yemek detay sayfası: dish.html?id=<slug> */
(function () {
  const { t } = SMG.i18n;
  const ui = SMG.ui, N = SMG.nutrition, esc = ui.esc;
  const slug = new URLSearchParams(location.search).get('id');
  let dish, menu;

  function backLink() {
    const ref = document.referrer && new URL(document.referrer, location.href);
    const href = ref && ref.origin === location.origin && /week\.html/.test(ref.pathname) ? 'week.html' + ref.hash : 'index.html';
    return `<a class="crumb" href="${esc(href)}">${ui.ICON.arrowL}${esc(t('dish.back'))}</a>`;
  }

  function render() {
    const main = document.getElementById('main');
    if (!dish) {
      document.title = 'SmartOS';
      main.innerHTML = backLink() + ui.emptyState(t('dish.notFound'), `<a class="btn btn-primary btn-sm" href="index.html">${esc(t('nav.today'))}</a>`);
      return;
    }
    const c = dish.calc;
    const name = SMG.i18n.field(dish, 'name');
    const altLang = SMG.i18n.lang === 'tr' ? 'en' : 'tr';
    const altName = dish[altLang] && dish[altLang].name;
    const desc = SMG.i18n.field(dish, 'desc');
    document.title = name + ' · SmartOS';

    const dates = menu.days.filter(d => d.items.some(i => i.dish.slug === dish.slug))
      .map(d => `<a class="badge" href="week.html#${d.date}">${esc(SMG.i18n.date(SMG.api.parseISO(d.date), { weekday: 'long', day: 'numeric', month: 'short' }))}</a>`);

    const incomplete = dish.status === 'incomplete' || c.missingFields.filter(f => f !== 'photo').length
      ? `<div class="notice warn" style="margin-top:20px">${ui.ICON.alert}<div><strong>${esc(t('dish.incompleteTitle'))}</strong><br>${esc(t('dish.incompleteText'))}
          <ul class="missing-list">${c.missingFields.map(f => `<li class="badge incomplete">${esc(t('missing.' + f))}</li>`).join('')}</ul></div></div>` : '';

    const facts = [
      ['dish.portion', dish.portion_g ? SMG.i18n.num(dish.portion_g) + ' g' : '—'],
      ['dish.prep', SMG.i18n.minutes(dish.prep)],
      ['dish.cook', dish.cook === 0 ? '—' : SMG.i18n.minutes(dish.cook)],
      ['dish.servings', dish.servings ? t('dish.servingsVal', { n: dish.servings }) : '—']
    ];

    const srcText = c.sources.length ? c.sources.map(s => t('dish.src.' + s)).join(', ') : '—';
    const nutrition = `
      <section class="panel section">
        <h2>${esc(t('dish.nutrition'))}</h2>
        <p class="panel-sub">${esc(t('dish.nutritionSub', { g: dish.portion_g ? SMG.i18n.num(dish.portion_g) : '—' }))}</p>
        ${c.complete ? `<div class="nutri-top">${ui.macroDonut(c)}<div>${ui.nutrientBars(c.perServing)}</div></div>` : ''}
        ${ui.nutrientCells(c.perServing)}
        <div class="notice">${ui.ICON.info}<span>${esc(t('dish.nutritionNote', { src: srcText }))}</span></div>
      </section>`;

    const ingRows = c.portionRows.map(r => {
      const nm = r.ing ? (SMG.i18n.lang === 'en' ? r.ing.en : r.ing.tr) : r.key;
      const sub = r.ing && SMG.i18n.lang === 'en' ? r.ing.tr : (r.ing ? r.ing.en : '');
      const fmt = g => g == null ? '—' : (g < 10 ? SMG.i18n.num(g, 1) : SMG.i18n.num(Math.round(g))) + ' g';
      return `<tr><td>${esc(nm)}<span class="ing-sub">${esc(sub)}</span></td><td class="num">${fmt(r.perPortion)}</td><td class="num">${fmt(r.recipeGrams)}</td></tr>`;
    }).join('');
    const ingredients = `
      <section class="panel">
        <h2>${esc(t('dish.ingredients'))}</h2>
        <p class="panel-sub">${esc(t('dish.ingredientsSub'))}</p>
        ${c.portionRows.length ? `<table class="table"><thead><tr><th>${esc(t('dish.ing'))}</th><th class="num">${esc(t('dish.perPortion'))}</th><th class="num">${esc(t('dish.perRecipe', { n: dish.servings }))}</th></tr></thead><tbody>${ingRows}</tbody></table>`
          : `<p class="muted">${esc(t('missing.ingredients'))}: —</p>`}
      </section>`;

    const algMap = Object.fromEntries(c.allergens.map(a => [a.code, a.level]));
    const allergens = `
      <section class="panel">
        <h2>${esc(t('dish.allergens'))}</h2>
        <p class="panel-sub">${esc(t('dish.allergensSub'))}</p>
        ${c.allergensKnown ? `
          <div class="allergen-grid">${N.ALLERGEN_CODES.map(code => {
            const lv = algMap[code];
            const cls = lv === 'contains' ? 'contains' : lv === 'may_contain' ? 'may' : '';
            const icon = lv ? ui.ICON.alert : ui.ICON.check;
            const label = lv === 'contains' ? t('dish.alg.contains') : lv === 'may_contain' ? t('dish.alg.may') : t('dish.alg.none');
            return `<div class="alg ${cls}" title="${esc(label)}">${icon}<span>${esc(SMG.i18n.allergen(code))}<span class="visually-hidden"> — ${esc(label)}</span></span></div>`;
          }).join('')}</div>
          <div class="notice warn" style="margin-top:16px">${ui.ICON.alert}<span>${esc(t('dish.alg.crossNote'))}</span></div>`
          : `<div class="notice warn">${ui.ICON.alert}<span>${esc(t('dish.alg.unknown'))}</span></div>`}
      </section>`;

    const steps = (dish.steps || []).map(s => {
      const meta = [`<span class="badge">${esc(t('phase.' + s.phase))}</span>`];
      if (s.temp) meta.push(`<span class="badge">${s.temp} °C</span>`);
      if (s.min) meta.push(`<span class="badge">${esc(SMG.i18n.minutes(s.min))}</span>`);
      return `<li><div><p>${esc(SMG.i18n.lang === 'en' && s.en ? s.en : s.tr)}</p><div class="step-meta">${meta.join('')}</div></div></li>`;
    }).join('');
    const recipe = `
      <section class="panel">
        <h2>${esc(t('dish.recipe'))}</h2>
        <div class="notice warn" style="margin:10px 0 18px">${ui.ICON.info}<span>${esc(t('dish.recipeNote'))}</span></div>
        ${steps ? `<ol class="steps">${steps}</ol>` : `<p class="muted">${esc(t('missing.recipe'))}: —</p>`}
      </section>`;

    main.innerHTML = `
      ${backLink()}
      <div class="dish-hero">
        <div class="rise"><div class="dish-photo">${ui.dishVisual(dish)}</div>${ui.photoCredit(dish)}</div>
        <div class="dish-info rise" style="animation-delay:80ms">
          <span class="eyebrow">${esc(t('cat.' + dish.category))}</span>
          <h1>${esc(name)}</h1>
          ${altName && altName !== name ? `<p class="dish-alt">${esc(altName)}</p>` : ''}
          ${desc ? `<p class="dish-desc">${esc(desc)}</p>` : ''}
          ${ui.dietBadges(dish, { full: true, sample: true })}
          <dl class="facts">${facts.map(([k, v]) => `<div class="fact"><dt>${esc(t(k))}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
          <div><span class="small muted">${esc(t('dish.onMenu'))}:</span> <span class="badges" style="display:inline-flex;margin-left:4px">${dates.length ? dates.join('') : esc(t('dish.notOnMenu'))}</span></div>
        </div>
      </div>
      ${incomplete}
      ${nutrition}
      <div class="two-col section">
        ${ingredients}
        ${allergens}
      </div>
      <div class="section">${recipe}</div>
      <div class="section" id="comments"></div>`;
    if (SMG.comments && dish.slug) SMG.comments.mount(document.getElementById('comments'), dish.slug);
  }

  function boot() { ui.header(null); ui.footer(); render(); }

  Promise.all([SMG.api.getDish(slug), SMG.api.getWeekMenu(), SMG.api.getInfo()]).then(([d, m, info]) => {
    ui.setInfo(info);
    dish = d; menu = m || { days: [] };
    boot();
    SMG.i18n.onChange(boot);
  }).catch(err => {
    console.error(err);
    ui.header(null); ui.footer();
    document.getElementById('main').innerHTML = backLink() + ui.emptyState(t('error.load'));
  });
})();
