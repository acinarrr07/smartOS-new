/*
 * Veri erişim katmanı.
 *  - mode 'server': sayfa FastAPI tarafından sunuluyorsa veriler /api/public/* uçlarından gelir.
 *  - mode 'local' : sunucu yoksa (file:// veya statik sunucu) js/data/menu-data.js içindeki gerçek haftalık menü,
 *    o dosya yoksa js/data/sample-data.js içindeki örnek menü kullanılır.
 * Sayfa kodları hangi modda olduğunu bilmek zorunda değildir; tüm fonksiyonlar Promise döndürür.
 */
window.SMG = window.SMG || {};

SMG.api = (function () {
  const FEEDBACK_KEY = 'smg.feedback.preview';
  const API = 'api/public';

  function pad(n) { return String(n).padStart(2, '0'); }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseISO(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }

  async function getJSON(path) {
    const r = await fetch(path, { headers: { Accept: 'application/json' } });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }

  /* ---------- Mod tespiti ---------- */
  let ready = null;
  const state = { mode: 'local', menu: null };
  function init() {
    if (ready) return ready;
    ready = (async () => {
      if (location.protocol === 'http:' || location.protocol === 'https:') {
        try {
          const r = await fetch(API + '/menu/current', { headers: { Accept: 'application/json' } });
          const type = r.headers.get('content-type') || '';
          if ((r.ok || r.status === 404) && type.includes('application/json')) {
            state.mode = 'server';
            state.menu = r.ok ? normalizeMenu(await r.json()) : null;
            return;
          }
        } catch (e) { /* sunucu yok → yerel örnek veri */ }
      }
      state.mode = 'local';
      state.menu = local().menu;
    })();
    return ready;
  }

  // Eşleşmemiş menü kalemi için geçici kayıt (Aşama 5'te sunucu bunları "eksik veri" yemeği olarak oluşturacak)
  function stubDish(rawText) {
    const d = { slug: '', category: 'other', status: 'incomplete', isSample: false, tr: { name: rawText, desc: null }, en: { name: null, desc: null },
      portion_g: null, servings: null, prep: null, cook: null, ingredients: [], steps: [], photo: null };
    d.calc = SMG.nutrition.compute(d, {});
    return d;
  }
  function normalizeMenu(m) {
    m.days.forEach(day => { day.items = day.items.map(i => i.dish ? i : Object.assign({}, i, { dish: stubDish(i.rawText) })); });
    return m;
  }

  /* ---------- Yerel örnek veri ---------- */
  function anchorMonday(ref) {
    const d = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
    const wd = d.getDay(); // 0 Pazar … 6 Cumartesi
    d.setDate(d.getDate() + (wd === 0 ? 1 : wd === 6 ? 2 : 1 - wd));
    return d;
  }
  let localCache = null;
  function local() {
    if (localCache) return localCache;
    const db = SMG.SAMPLE, real = SMG.MENU;
    const ingredients = Object.assign({}, db.ingredients, real ? real.ingredients : {});
    const onMenu = new Set(real ? real.days.flat() : []); // gerçek menüde geçen ortak yemek "örnek" sayılmaz
    const dishes = (real ? real.dishes : []).concat(db.dishes)
      .map(d => Object.assign({ isSample: !onMenu.has(d.slug), photo: null }, d, { calc: SMG.nutrition.compute(d, ingredients) }));
    const bySlug = Object.fromEntries(dishes.map(d => [d.slug, d]));
    if (real) {
      const start = parseISO(real.weekStart);
      const days = real.days.map((slugs, i) => ({
        date: iso(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)),
        items: slugs.map((s, pos) => ({ position: pos + 1, matchStatus: 'exact', dish: bySlug[s] }))
      }));
      localCache = { dishes, bySlug, menu: { title: 'Haftalık menü', source: 'manual_upload', stale: iso(new Date()) > real.weekEnd, weekStart: real.weekStart, weekEnd: real.weekEnd, days } };
      return localCache;
    }
    const monday = anchorMonday(new Date());
    const days = db.weekTemplate.map((slugs, i) => {
      const date = new Date(monday); date.setDate(monday.getDate() + i);
      return { date: iso(date), items: slugs.map((s, pos) => ({ position: pos + 1, matchStatus: 'exact', dish: bySlug[s] })) };
    });
    localCache = { dishes, bySlug, menu: { title: 'Örnek haftalık menü', source: 'sample', stale: false, weekStart: days[0].date, weekEnd: days[4].date, days } };
    return localCache;
  }

  /* ---------- Genel arayüz ---------- */
  async function getInfo() {
    await init();
    return { mode: state.mode, sample: !state.menu || state.menu.source === 'sample', stale: !!(state.menu && state.menu.stale) };
  }
  async function getWeekMenu() { await init(); return state.menu; }
  async function getDishes() {
    await init();
    return state.mode === 'server' ? getJSON(API + '/dishes') : local().dishes;
  }
  async function getDish(slug) {
    await init();
    if (!slug || !/^[a-z0-9-]+$/.test(slug)) return null;
    return state.mode === 'server' ? getJSON(API + '/dishes/' + encodeURIComponent(slug)) : (local().bySlug[slug] || null);
  }

  // ---- Anket ----
  function readLocal() {
    const raw = localStorage.getItem(FEEDBACK_KEY); // erişim hatası çağırana fırlatılır
    try { const v = JSON.parse(raw || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  }
  async function submitFeedback(resp) {
    await init();
    if (state.mode === 'server') {
      let r;
      try {
        r = await fetch(API + '/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(resp) });
      } catch (e) { const err = new Error('network'); err.code = 'network'; throw err; }
      if (r.status === 429) { const err = new Error('rate'); err.code = 'rate'; throw err; }
      if (!r.ok) { const err = new Error('HTTP ' + r.status); err.code = 'server'; throw err; }
      return r.json();
    }
    const list = readLocal();
    list.push(Object.assign({ submitted_at: new Date().toISOString(), source: 'web-preview' }, resp));
    localStorage.setItem(FEEDBACK_KEY, JSON.stringify(list));
    return { ok: true, stored: 'local' };
  }
  function localFeedback() { try { return readLocal(); } catch (e) { return null; } }
  function clearLocalFeedback() { try { localStorage.removeItem(FEEDBACK_KEY); return true; } catch (e) { return false; } }

  return {
    get mode() { return state.mode; }, init, iso, parseISO, getInfo, getWeekMenu, getDishes, getDish,
    submitFeedback, localFeedback, clearLocalFeedback
  };
})();
