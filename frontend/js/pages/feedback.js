/* Kullanıcı anketi (§17). Alan adları schema.sql → feedback_responses ile aynıdır. */
(function () {
  const { t } = SMG.i18n;
  const ui = SMG.ui, esc = ui.esc;

  const QUESTIONS = [
    ['q_ease_of_use', 'fb.q.ease'], ['q_find_daily_menu', 'fb.q.findMenu'], ['q_dish_details', 'fb.q.details'],
    ['q_nutrition_clarity', 'fb.q.nutrition'], ['q_diet_filters', 'fb.q.filters'], ['q_photos', 'fb.q.photos'],
    ['q_allergen_clarity', 'fb.q.allergens'], ['q_speed', 'fb.q.speed'], ['q_overall', 'fb.q.overall']
  ];
  let draft = {}, submitted = false;

  function csv(rows) {
    const cols = ['submitted_at', 'lang', 'source', ...QUESTIONS.map(q => q[0]), 'comment', 'consent'];
    const cell = v => { const s = String(v ?? ''); return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return '﻿' + [cols.join(','), ...rows.map(r => cols.map(c => cell(r[c])).join(','))].join('\r\n');
  }

  function localPanel() {
    if (SMG.api.mode === 'server') return ''; // yanıtlar sunucuya kaydediliyor
    const list = SMG.api.localFeedback();
    if (list === null) return `<div class="notice danger">${ui.ICON.alert}<span>${esc(t('fb.storageError'))}</span></div>`;
    return `<div class="notice warn local-store">${ui.ICON.info}<div class="local-store">
      <strong>${esc(t('fb.localTitle'))}</strong><span>${esc(t('fb.localText'))}</span>
      <div class="row"><span>${esc(t('fb.localCount', { n: list.length }))}</span>
        <button type="button" class="btn btn-ghost btn-sm" data-act="csv"${list.length ? '' : ' disabled'}>${esc(t('fb.download'))}</button>
        <button type="button" class="btn btn-ghost btn-sm" data-act="clear"${list.length ? '' : ' disabled'}>${esc(t('fb.clear'))}</button></div></div></div>`;
  }

  function render() {
    const main = document.getElementById('main');
    // Sunucu yokken (ör. GitHub Pages) yanıtlar Google Form'da toplanır
    const formUrl = SMG.config && SMG.config.surveyUrl;
    if (SMG.api.mode !== 'server' && formUrl) {
      main.innerHTML = `<section class="hero"><div class="hero-top rise"><span class="eyebrow">SmartOS</span>
          <h1>${t('fb.title')}</h1><p class="muted" style="max-width:62ch">${esc(t('fb.intro'))}</p></div></section>
        <div class="survey">
          <div><a class="btn btn-primary" href="${esc(formUrl)}" target="_blank" rel="noopener">${esc(t('fb.openForm'))}</a></div>
          <p class="hint">${esc(t('fb.formNote'))}</p>
        </div>`;
      return;
    }
    if (submitted) {
      main.innerHTML = `<section class="hero"><div class="hero-top rise"><span class="eyebrow">SmartOS</span><h1>${t('fb.title')}</h1></div></section>
        <div class="survey">
          <div class="notice olive">${ui.ICON.check}<span>${esc(t('fb.thanks'))}</span></div>
          <div><button type="button" class="btn btn-primary" data-act="again">${esc(t('fb.another'))}</button></div>
          ${localPanel()}
        </div>`;
      return;
    }
    main.innerHTML = `
      <section class="hero"><div class="hero-top rise">
        <span class="eyebrow">SmartOS</span>
        <h1>${t('fb.title')}</h1>
        <p class="muted" style="max-width:62ch">${esc(t('fb.intro'))}</p>
      </div></section>
      <form class="survey" id="survey" novalidate>
        ${localPanel()}
        ${QUESTIONS.map(([key, label], i) => `
          <fieldset class="q" data-q="${key}">
            <legend><span class="qn">${i + 1}.</span>${esc(t(label))}</legend>
            <div class="likert">${[1, 2, 3, 4, 5].map(v => `
              <label><input type="radio" name="${key}" value="${v}"${draft[key] === v ? ' checked' : ''}><span>${v}</span></label>`).join('')}
            </div>
            <div class="likert-ends" aria-hidden="true"><span>${esc(t('fb.scaleLow'))}</span><span>${esc(t('fb.scaleHigh'))}</span></div>
          </fieldset>`).join('')}
        <div class="field">
          <label for="comment">${esc(t('fb.comment'))}</label>
          <textarea id="comment" name="comment" maxlength="2000">${esc(draft.comment || '')}</textarea>
        </div>
        <label class="consent"><input type="checkbox" id="consent"${draft.consent ? ' checked' : ''}><span>${esc(t('fb.consent'))}</span></label>
        <p class="form-error" id="form-error" role="alert" hidden></p>
        <div><button type="submit" class="btn btn-primary">${esc(t('fb.submit'))}</button></div>
      </form>`;

    const form = document.getElementById('survey');
    form.addEventListener('change', e => {
      if (e.target.type === 'radio') { draft[e.target.name] = +e.target.value; e.target.closest('.q').classList.remove('invalid'); }
      if (e.target.id === 'consent') draft.consent = e.target.checked;
    });
    form.querySelector('#comment').addEventListener('input', e => { draft.comment = e.target.value; });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const missing = QUESTIONS.filter(([k]) => !(draft[k] >= 1 && draft[k] <= 5));
      form.querySelectorAll('.q').forEach(f => f.classList.toggle('invalid', missing.some(([k]) => k === f.dataset.q)));
      const err = document.getElementById('form-error');
      if (missing.length || !draft.consent) {
        err.textContent = t('fb.errRequired'); err.hidden = false;
        const first = form.querySelector('.q.invalid input') || form.querySelector('#consent');
        first.focus();
        return;
      }
      const resp = { lang: SMG.i18n.lang, consent: 1, comment: (draft.comment || '').trim().slice(0, 2000) || null };
      QUESTIONS.forEach(([k]) => (resp[k] = draft[k]));
      const btn = form.querySelector('button[type=submit]');
      btn.disabled = true; // çift gönderimi engelle
      try {
        await SMG.api.submitFeedback(resp);
        draft = {}; submitted = true; render(); window.scrollTo({ top: 0 });
      } catch (ex) {
        const key = ex.code === 'network' ? 'fb.err.network' : ex.code === 'rate' ? 'fb.err.rate' : ex.code === 'server' ? 'fb.err.server' : 'fb.storageError';
        err.textContent = t(key); err.hidden = false;
        btn.disabled = false;
      }
    });
  }

  document.getElementById('main').addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    if (b.dataset.act === 'again') { submitted = false; render(); }
    if (b.dataset.act === 'csv') {
      const list = SMG.api.localFeedback() || [];
      const url = URL.createObjectURL(new Blob([csv(list)], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url; a.download = 'smartos-anket-' + SMG.api.iso(new Date()) + '.csv';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    if (b.dataset.act === 'clear') {
      const n = (SMG.api.localFeedback() || []).length;
      if (confirm(t('fb.clearConfirm', { n }))) { SMG.api.clearLocalFeedback(); render(); }
    }
  });

  function boot() { ui.header('feedback'); ui.footer(); render(); }
  SMG.api.getInfo().then(info => {
    ui.setInfo(info);
    boot();
    SMG.i18n.onChange(boot);
  });
})();
