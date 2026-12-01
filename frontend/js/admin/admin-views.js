/* Yönetici paneli görünümleri: genel bakış, eksik veriler, yemek listesi, malzemeler, menüler, anket, sistem */
(function () {
  const A = ADM, esc = A.esc, ICON = A.ICON;
  const ALG = SMG.nutrition.ALLERGEN_CODES;
  const algName = c => ({ gluten: 'Gluten içeren tahıllar', milk: 'Süt ve süt ürünleri', egg: 'Yumurta', peanut: 'Yer fıstığı',
    tree_nut: 'Sert kabuklu yemişler', soy: 'Soya', fish: 'Balık', crustacean: 'Kabuklu deniz ürünleri', sesame: 'Susam',
    celery: 'Kereviz', mustard: 'Hardal', sulphite: 'Kükürt dioksit ve sülfitler', lupin: 'Acı bakla', mollusc: 'Yumuşakçalar' }[c] || c);
  A.algName = algName;
  const DIET_TR = { plant: 'Bitkisel', dairy_egg_honey: 'Süt/yumurta/bal', meat_fish: 'Et/balık', unknown: 'Bilinmiyor' };
  const GLUTEN_TR = { none: 'Yok', contains: 'İçerir', may_contain: 'İçerebilir', unknown: 'Bilinmiyor' };
  const SRC_TR = { TurKomp: 'TürKomp', USDA_FDC: 'USDA FDC', label: 'Ürün etiketi', manual_estimate: 'Manuel tahmin', sample_unverified: 'Örnek (doğrulanmadı)' };
  A.SRC_TR = SRC_TR;

  function syncRunsTable(runs) {
    if (!runs.length) return '<p class="muted small">Henüz OBS senkronu çalışmadı.</p>';
    return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Zaman</th><th>Tetik</th><th>Durum</th><th>Mesaj</th></tr></thead><tbody>
      ${runs.map(r => `<tr><td>${A.fmtTime(r.started_at)}</td><td>${esc({ schedule: 'Zamanlanmış', manual: 'Elle', upload: 'Yükleme' }[r.trigger] || r.trigger)}</td>
        <td>${A.st(r.status)}</td><td>${esc(r.message || '')}${r.step ? `<span class="sub">Adım: ${esc(r.step)}</span>` : ''}</td></tr>`).join('')}
    </tbody></table></div>`;
  }
  function menusTable(menus) {
    if (!menus.length) return '<p class="muted small">Henüz menü yok.</p>';
    return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Hafta</th><th>Kaynak</th><th>Durum</th><th class="num">Kalem</th><th class="num">Eksik bilgili</th></tr></thead><tbody>
      ${menus.map(m => `<tr class="clickable" data-href="#/menu/${m.id}"><td><b>${A.fmtDate(m.week_start)} – ${A.fmtDate(m.week_end)}</b><span class="sub">${esc(m.title)}</span></td>
        <td>${esc(A.SOURCE_TR[m.source] || m.source)}</td><td>${A.st(m.status)}</td><td class="num">${m.items}</td>
        <td class="num">${m.incomplete ? `<span class="st incomplete">${m.incomplete}</span>` : '0'}</td></tr>`).join('')}
    </tbody></table></div>`;
  }
  // Tablo satırına tıklayınca git
  document.addEventListener('click', e => {
    const tr = e.target.closest('tr[data-href]');
    if (tr && !e.target.closest('button, a, select, input')) location.hash = tr.dataset.href;
  });

  async function syncNow(btn) {
    btn.disabled = true;
    try {
      const r = await A.post('/sync', {});
      A.toast(`OBS: ${A.STATUS_TR[r.status] || r.status} — ${r.message}`, r.status === 'error');
      A.render();
    } catch (e) { A.toast(e.message, true); btn.disabled = false; }
  }

  /* ---------- Genel bakış ---------- */
  A.route('overview', async view => {
    const o = await A.get('/overview');
    A.setCounts({ missing: o.dishes.incomplete + o.dishes.review });
    view.innerHTML = A.head('Genel bakış', 'Veri durumu, menüler ve OBS bağlantısı.') + `
      <div class="stats">
        <a class="stat" href="#/dishes"><b>${o.dishes.real}</b><span>Gerçek yemek kaydı</span></a>
        <a class="stat danger" href="#/missing"><b>${o.dishes.incomplete}</b><span>Eksik verili yemek</span></a>
        <a class="stat warn" href="#/missing"><b>${o.dishes.review}</b><span>Kontrol bekleyen</span></a>
        <a class="stat" href="#/dishes"><b>${o.dishes.approved}</b><span>Onaylı yemek</span></a>
        <a class="stat warn" href="#/missing"><b>${o.dishes.noPhoto}</b><span>Fotoğrafı olmayan</span></a>
        <a class="stat" href="#/feedback"><b>${o.feedback}</b><span>Anket yanıtı</span></a>
      </div>
      ${o.needsReview ? `<div class="notice warn" style="margin-bottom:18px">${ICON.alert}<span>${o.needsReview} menü kontrol bekliyor ve sitede yayında değil. <a href="#/menus">Menüler</a></span></div>` : ''}
      <div class="box-grid two">
        <section class="box"><h2>Son menüler</h2><p class="muted">Satıra tıklayarak eşleştirmeleri kontrol edin.</p>${menusTable(o.menus)}
          <p style="margin-top:12px"><a class="btn btn-ghost btn-sm" href="#/menus">Menü PDF'i yükle</a></p></section>
        <section class="box"><h2>OBS bağlantısı</h2>
          <p class="muted">${o.obs.enabled && o.obs.credentialsConfigured
            ? `Otomatik kontrol açık: her ${o.obs.intervalMinutes} dakikada bir.`
            : 'Otomatik kontrol kapalı. OBS API\'si yetkilendirme istiyor (HTTP 401); Bilgi İşlem\'den alınan token .env dosyasına girilince açılır. O zamana kadar menü PDF\'ini Menüler sayfasından yükleyin.'}</p>
          <p style="margin-bottom:12px"><button class="btn btn-ghost btn-sm" type="button" id="sync">Şimdi kontrol et</button></p>
          ${syncRunsTable(o.syncRuns)}</section>
      </div>`;
    view.querySelector('#sync').addEventListener('click', e => syncNow(e.currentTarget));
  });

  /* ---------- Eksik veriler ---------- */
  A.route('missing', async view => {
    const all = await A.get('/dishes');
    const list = all.filter(d => !d.isSample && (d.status === 'incomplete' || d.status === 'review'))
      .sort((a, b) => (b.lastServed || '').localeCompare(a.lastServed || '') || a.name_tr.localeCompare(b.name_tr, 'tr'));
    A.setCounts({ missing: list.length });
    view.innerHTML = A.head('Eksik veriler', 'Menüde görülen ama bilgileri tamamlanmamış yemekler. En son sunulanlar üstte.') +
      (list.length ? `<div class="box"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Yemek</th><th>Durum</th><th>Eksikler</th><th class="num">Menüde</th><th>Son sunum</th></tr></thead><tbody>
        ${list.map(d => `<tr class="clickable" data-href="#/dish/${d.id}"><td><b>${esc(d.name_tr)}</b><span class="sub">${esc(A.catName(d.category))}</span></td>
          <td>${A.st(d.status)}</td><td><div class="badges">${d.missing.map(m => `<span class="badge incomplete">${esc(A.MISSING_TR[m] || m)}</span>`).join('') || '<span class="muted small">—</span>'}</div></td>
          <td class="num">${d.menuCount}</td><td>${A.fmtDate(d.lastServed)}</td></tr>`).join('')}
      </tbody></table></div></div>`
      : `<div class="empty">${ICON.check}<p>Eksik verili yemek yok.</p></div>`);
  });

  /* ---------- Yemek listesi ---------- */
  A.route('dishes', async view => {
    const all = await A.get('/dishes');
    let q = '', filter = 'real';
    view.innerHTML = A.head('Yemekler', 'Tüm yemek kayıtları. Örnek veriler ayrı işaretlidir ve gerçek menülere bağlanmaz.',
      `<a class="btn btn-primary" href="#/dish/new">${ICON.plus.replace('<svg', '<svg width="16" height="16"')} Yeni yemek</a>`) + `
      <div class="box">
        <div class="form-grid" style="margin-bottom:14px">
          <label class="f"><span>Ara</span><input id="q" type="search" placeholder="Yemek adı"></label>
          <label class="f"><span>Göster</span><select id="flt">
            <option value="real">Gerçek kayıtlar</option><option value="incomplete">Eksik veri</option><option value="review">Kontrol bekleyen</option>
            <option value="approved">Onaylı</option><option value="sample">Örnek veri</option><option value="archived">Arşiv</option><option value="all">Tümü</option>
          </select></label>
        </div>
        <div id="list"></div>
      </div>`;
    function draw() {
      const nq = SMG.nutrition.normalize(q);
      const rows = all.filter(d => {
        if (filter === 'real' && (d.isSample || d.status === 'archived')) return false;
        if (filter === 'sample' && !d.isSample) return false;
        if (['incomplete', 'review', 'approved', 'archived'].includes(filter) && (d.status !== filter || (filter !== 'archived' && d.isSample))) return false;
        return !nq || SMG.nutrition.normalize(d.name_tr + ' ' + (d.name_en || '')).includes(nq);
      });
      view.querySelector('#list').innerHTML = rows.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Yemek</th><th>Kategori</th><th>Durum</th><th class="num">kcal/porsiyon</th><th>Eksikler</th><th class="num">Menüde</th></tr></thead><tbody>
        ${rows.map(d => `<tr class="clickable" data-href="#/dish/${d.id}"><td><b>${esc(d.name_tr)}</b>${d.name_en ? `<span class="sub">${esc(d.name_en)}</span>` : ''}</td>
          <td>${esc(A.catName(d.category))}</td><td>${A.st(d.status)} ${d.isSample ? A.st('sample') : ''}</td>
          <td class="num">${d.kcal != null ? Math.round(d.kcal) : '—'}</td>
          <td><div class="badges">${d.missing.filter(m => m !== 'allergens').map(m => `<span class="badge">${esc(A.MISSING_TR[m] || m)}</span>`).join('')}</div></td>
          <td class="num">${d.menuCount}</td></tr>`).join('')}</tbody></table></div><p class="hint" style="margin-top:10px">${rows.length} kayıt</p>`
        : '<p class="muted">Kayıt yok.</p>';
    }
    view.querySelector('#q').addEventListener('input', e => { q = e.target.value; draw(); });
    view.querySelector('#flt').addEventListener('change', e => { filter = e.target.value; draw(); });
    draw();
  });

  /* ---------- Malzemeler ---------- */
  A.route('ingredients', async view => {
    const all = await A.get('/ingredients');
    view.innerHTML = A.head('Malzemeler', '100 g başına besin değerleri, diyet sınıfı ve alerjenler. Bir malzemeyi değiştirmek onu kullanan tüm yemekleri yeniden hesaplar.',
      `<a class="btn btn-primary" href="#/ingredient/new">Yeni malzeme</a>`) + `
      <div class="box"><label class="f" style="max-width:320px;margin-bottom:12px"><span>Ara</span><input id="q" type="search"></label><div id="list"></div></div>`;
    const draw = q => {
      const nq = SMG.nutrition.normalize(q);
      const rows = all.filter(i => !nq || SMG.nutrition.normalize(i.tr + ' ' + (i.en || '')).includes(nq));
      view.querySelector('#list').innerHTML = `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Malzeme</th><th>Diyet</th><th>Gluten</th><th>Alerjenler</th><th class="num">kcal/100 g</th><th>Kaynak</th><th class="num">Yemek</th></tr></thead><tbody>
        ${rows.map(i => `<tr class="clickable" data-href="#/ingredient/${i.id}"><td><b>${esc(i.tr)}</b><span class="sub">${esc(i.en || '')}</span></td>
          <td>${esc(DIET_TR[i.diet])}</td><td>${esc(GLUTEN_TR[i.gluten])}</td>
          <td>${i.allergens.map(a => `<span class="badge">${esc(algName(a.code))}${a.level === 'may_contain' ? ' (eser)' : ''}</span>`).join(' ') || '—'}</td>
          <td class="num">${i.n && i.n[0] != null ? Math.round(i.n[0]) : '<span class="st incomplete">yok</span>'}</td>
          <td>${i.source ? (i.source === 'sample_unverified' ? A.st('sample') : esc(SRC_TR[i.source])) : '—'}</td><td class="num">${i.usedBy}</td></tr>`).join('')}
      </tbody></table></div>`;
    };
    view.querySelector('#q').addEventListener('input', e => draw(e.target.value));
    draw('');
  });

  A.route('ingredient', async (view, id) => {
    const isNew = id === 'new';
    const all = await A.get('/ingredients');
    const ing = isNew ? { tr: '', en: '', diet: 'unknown', gluten: 'unknown', allergens: [], n: null, source: null, usedBy: 0 }
      : all.find(i => String(i.id) === id);
    if (!ing) throw new Error('Malzeme bulunamadı');
    const N = ['energy_kcal', 'protein_g', 'carb_g', 'fat_g', 'fiber_g', 'salt_g'];
    const NL = ['Enerji (kcal)', 'Protein (g)', 'Karbonhidrat (g)', 'Yağ (g)', 'Lif (g)', 'Tuz (g)'];
    const amap = Object.fromEntries(ing.allergens.map(a => [a.code, a.level]));
    view.innerHTML = A.head(isNew ? 'Yeni malzeme' : ing.tr, isNew ? '' : `${ing.usedBy} yemekte kullanılıyor.`,
      `<a class="btn btn-ghost" href="#/ingredients">Listeye dön</a>`) + `
      <form class="form" id="f" novalidate>
        <section class="box"><h2>Temel bilgiler</h2>
          <div class="form-grid">
            <label class="f"><span>Türkçe ad *</span><input name="name_tr" required maxlength="120" value="${esc(ing.tr)}"></label>
            <label class="f"><span>İngilizce ad</span><input name="name_en" maxlength="120" value="${esc(ing.en || '')}"></label>
            <label class="f"><span>Diyet sınıfı</span><select name="diet_class">${Object.entries(DIET_TR).map(([k, v]) => `<option value="${k}"${k === ing.diet ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
            <label class="f"><span>Gluten</span><select name="gluten">${Object.entries(GLUTEN_TR).map(([k, v]) => `<option value="${k}"${k === ing.gluten ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
          </div>
          <p class="hint" style="margin-top:8px">“Bilinmiyor” seçilen malzemeyi içeren yemekler vegan/vejetaryen/gluten içermeyen etiketi almaz.</p>
        </section>
        <section class="box"><h2>Besin değerleri (100 g başına)</h2>
          <p class="muted">Bilinmeyen değeri boş bırakın; 0 yazmayın. Bir değer bile girilirse kaynak zorunludur.</p>
          <div class="form-grid">
            ${N.map((k, i) => `<label class="f"><span>${NL[i]}</span><input name="${k}" inputmode="decimal" value="${ing.n && ing.n[i] != null ? ing.n[i] : ''}"></label>`).join('')}
            <label class="f"><span>Kaynak</span><select name="source"><option value="">—</option>${Object.entries(SRC_TR).map(([k, v]) => `<option value="${k}"${k === ing.source ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
            <label class="f"><span>Kaynak kodu (ör. TürKomp gıda kodu)</span><input name="source_ref" maxlength="120" value="${esc(ing.source_ref || '')}"></label>
            <label class="f wide"><span>Not</span><input name="note" maxlength="500" value="${esc(ing.note || '')}" placeholder="ör. tuz = sodyum × 2,5"></label>
          </div>
        </section>
        <section class="box"><h2>Alerjenler</h2>
          <div class="alg-edit">${ALG.map(c => `<label><span>${esc(algName(c))}</span><select name="alg_${c}">
            <option value="">Yok</option><option value="contains"${amap[c] === 'contains' ? ' selected' : ''}>İçerir</option>
            <option value="may_contain"${amap[c] === 'may_contain' ? ' selected' : ''}>İçerebilir (eser)</option></select></label>`).join('')}</div>
        </section>
        <div class="admin-actions">
          <button class="btn btn-primary" type="submit">Kaydet</button>
          ${!isNew ? `<button class="btn btn-ghost" type="button" id="delete"${ing.usedBy ? ` disabled title="Önce yemeklerden çıkarın"` : ''}>Sil</button>` : ''}
        </div>
      </form>`;
    const f = view.querySelector('#f');
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const v = n => f.elements[n].value;
      const vals = N.map(k => A.numOrNull(v(k)));
      if (vals.some(x => x != null && (isNaN(x) || x < 0))) { A.toast('Besin değerleri sayı olmalı ve negatif olamaz', true); return; }
      const any = vals.some(x => x != null);
      if (any && !v('source')) { A.toast('Besin değeri girildiyse kaynak seçilmeli', true); return; }
      const body = {
        name_tr: v('name_tr').trim(), name_en: A.strOrNull(v('name_en')), diet_class: v('diet_class'), gluten: v('gluten'),
        nutrients: any ? Object.assign(Object.fromEntries(N.map((k, i) => [k, vals[i]])), { source: v('source'), source_ref: A.strOrNull(v('source_ref')), note: A.strOrNull(v('note')) }) : null,
        allergens: ALG.filter(c => v('alg_' + c)).map(c => ({ code: c, level: v('alg_' + c) }))
      };
      if (!body.name_tr) { A.toast('Türkçe ad gerekli', true); return; }
      try {
        const r = isNew ? await A.post('/ingredients', body) : await A.put('/ingredients/' + id, body);
        A.toast('Malzeme kaydedildi' + (ing.usedBy ? '; ilgili yemekler yeniden hesaplandı' : ''));
        if (isNew) location.hash = '#/ingredient/' + r.id; else A.render();
      } catch (err) { A.toast(err.message, true); }
    });
    const delBtn = view.querySelector('#delete');
    if (delBtn) delBtn.addEventListener('click', async () => {
      if (!confirm(`“${ing.tr}” kalıcı olarak silinecek. Emin misiniz?`)) return;
      try { await A.del('/ingredients/' + id); A.toast('Silindi'); location.hash = '#/ingredients'; } catch (err) { A.toast(err.message, true); }
    });
  });

  /* ---------- Menüler ---------- */
  A.route('menus', async view => {
    const menus = await A.get('/menus');
    view.innerHTML = A.head('Menüler', 'OBS\'den indirilen haftalık menü PDF\'ini yükleyin; günler ve yemekler otomatik okunur.') + `
      <section class="box"><h2>Menü PDF'i yükle</h2>
        <p class="muted">Aynı PDF iki kez işlenmez. Okunamayan veya eksik okunan menüler yayımlanmaz, kontrolünüze sunulur.</p>
        <div class="admin-actions"><input class="inp" type="file" id="pdf" accept="application/pdf,.pdf" style="max-width:360px">
          <button class="btn btn-primary" type="button" id="up">Yükle ve oku</button></div>
        <div id="result" style="margin-top:14px"></div>
      </section>
      <section class="box"><h2>Tüm menüler</h2>${menusTable(menus)}</section>`;
    view.querySelector('#up').addEventListener('click', async e => {
      const file = view.querySelector('#pdf').files[0];
      if (!file) { A.toast('Önce bir PDF seçin', true); return; }
      if (file.size > 10 * 1024 * 1024) { A.toast('PDF 10 MB\'tan büyük olamaz', true); return; }
      e.currentTarget.disabled = true;
      try {
        const r = await A.post('/menus/upload', file, 'application/pdf');
        const box = view.querySelector('#result');
        if (r.status === 'duplicate') {
          box.innerHTML = `<div class="notice">${ICON.info}<span>Bu PDF daha önce yüklenmiş (${A.fmtDate(r.week_start)} – ${A.fmtDate(r.week_end)}). <a href="#/menu/${r.menu_id}">Menüyü aç</a></span></div>`;
        } else {
          box.innerHTML = `<div class="notice ${r.menu_status === 'published' ? 'olive' : 'warn'}">${r.menu_status === 'published' ? ICON.check : ICON.alert}<div>
            <b>${A.fmtDate(r.week_start)} – ${A.fmtDate(r.week_end)} menüsü okundu: ${r.items} kalem.</b>
            ${r.matched} kalem mevcut yemeklerle eşleşti, ${r.new_dishes.length} yeni yemek “eksik veri” olarak açıldı.
            ${r.menu_status === 'published' ? 'Menü yayında.' : 'Menü kontrol bekliyor, henüz yayında değil.'}
            ${r.warnings.length ? `<ul>${r.warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
            <div style="margin-top:8px"><a class="btn btn-ghost btn-sm" href="#/menu/${r.menu_id}">Eşleştirmeleri kontrol et</a></div></div></div>`;
          A.toast('Menü yüklendi');
        }
      } catch (err) { A.toast(err.message, true); }
      e.currentTarget.disabled = false;
    });
  });

  A.route('menu', async (view, id) => {
    const [{ menu, items }, dishes] = await Promise.all([A.get('/menus/' + id), A.get('/dishes')]);
    const real = dishes.filter(d => !d.isSample && d.status !== 'archived').sort((a, b) => a.name_tr.localeCompare(b.name_tr, 'tr'));
    const days = {};
    items.forEach(i => (days[i.serve_date] = days[i.serve_date] || []).push(i));
    const opts = sel => real.map(d => `<option value="${d.id}"${d.id === sel ? ' selected' : ''}>${esc(d.name_tr)}</option>`).join('');
    view.innerHTML = A.head(`${A.fmtDate(menu.week_start)} – ${A.fmtDate(menu.week_end)}`,
      `${menu.title} · ${A.SOURCE_TR[menu.source] || menu.source} · okuma yöntemi: ${menu.parse_method || '—'}`,
      `${A.st(menu.status)}
       ${menu.status === 'published' ? `<button class="btn btn-ghost btn-sm" data-status="needs_review">Yayından kaldır</button>` : `<button class="btn btn-primary btn-sm" data-status="published">Yayımla</button>`}
       <button class="btn btn-ghost btn-sm" id="del">Menüyü sil</button>
       <a class="btn btn-ghost btn-sm" href="#/menus">Menüler</a>`) + `
      <p class="hint" style="margin-bottom:14px">Yanlış eşleşen kalemi doğru yemeğe bağlayın; bu yazılış bundan sonra hep o yemeğe eşleşir. Örnek veride benzeri olanları yemek sayfasındaki “Örnek veriden doldur” ile tamamlayabilirsiniz.</p>
      ${Object.keys(days).sort().map(d => `<section class="box day-block"><h3>${esc(new Date(d + 'T00:00:00').toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' }))}</h3>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>PDF'teki yazılış</th><th>Bağlı yemek</th><th>Eşleşme</th><th>Değiştir</th></tr></thead><tbody>
        ${days[d].map(i => `<tr><td>${i.position}</td><td>${esc(i.raw_text)}${i.suggested_name ? `<span class="sub">Örnek veride benzeri: ${esc(i.suggested_name)}</span>` : ''}</td>
          <td>${i.dish_id ? `<a href="#/dish/${i.dish_id}">${esc(i.dish_name)}</a> ${A.st(i.dish_status)}` : '—'}</td><td>${A.st(i.match_status)}</td>
          <td><div class="reassign"><select aria-label="Yemek seç">${opts(i.dish_id)}</select><button class="btn btn-ghost btn-sm" data-item="${i.id}">Bağla</button></div></td></tr>`).join('')}
        </tbody></table></div></section>`).join('')}`;
    view.querySelectorAll('[data-status]').forEach(b => b.addEventListener('click', async () => {
      try { await A.post(`/menus/${id}/status`, { status: b.dataset.status }); A.toast(b.dataset.status === 'published' ? 'Menü yayımlandı' : 'Menü yayından kaldırıldı'); A.render(); }
      catch (err) { A.toast(err.message, true); }
    }));
    view.querySelector('#del').addEventListener('click', async () => {
      if (!confirm('Bu menü ve tüm kalemleri kalıcı olarak silinecek (yemek kayıtları ve PDF dosyası kalır). Emin misiniz?')) return;
      try { await A.del('/menus/' + id); A.toast('Menü silindi'); location.hash = '#/menus'; } catch (err) { A.toast(err.message, true); }
    });
    view.querySelectorAll('[data-item]').forEach(b => b.addEventListener('click', async () => {
      const sel = b.parentElement.querySelector('select');
      try { await A.put('/menu-items/' + b.dataset.item, { dish_id: Number(sel.value) }); A.toast('Kalem bağlandı'); A.render(); }
      catch (err) { A.toast(err.message, true); }
    }));
  });

  /* ---------- Anket ---------- */
  A.route('feedback', async view => {
    const s = await A.get('/feedback');
    const colors = ['#b03a2e', '#d9822b', '#c4b04a', '#7d9a4a', '#3f7a4a'];
    view.innerHTML = A.head('Anket sonuçları', 'Yalnızca gerçek katılımcı yanıtları. 1 = hiç katılmıyorum, 5 = tamamen katılıyorum.',
      `<button class="btn btn-primary" id="csv"${s.total ? '' : ' disabled'}>CSV indir</button>`) + `
      <div class="stats"><div class="stat"><b>${s.total}</b><span>Toplam yanıt</span></div>
        ${Object.entries(s.bySource).map(([k, v]) => `<div class="stat"><b>${v}</b><span>${esc({ web: 'Web formu', import: 'İçe aktarılan' }[k] || k)}</span></div>`).join('')}</div>
      ${s.total ? `<section class="box"><h2>Soru bazında</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Soru</th><th class="num">n</th><th class="num">Ort.</th><th class="num">Medyan</th><th>Dağılım (1→5)</th></tr></thead><tbody>
        ${s.questions.map(q => `<tr><td>${esc(q.tr)}</td><td class="num">${q.n}</td><td class="num">${q.mean != null ? q.mean.toFixed(2).replace('.', ',') : '—'}</td><td class="num">${q.median ?? '—'}</td>
          <td><div class="dist" title="${q.dist.map((n, i) => `${i + 1}: ${n}`).join(' · ')}">${q.dist.map((n, i) => n ? `<span style="width:${n / q.n * 100}%;background:${colors[i]}"></span>` : '').join('')}</div>
          <span class="sub">${q.dist.map((n, i) => `${i + 1}: ${n}`).join(' · ')}</span></td></tr>`).join('')}
      </tbody></table></div></section>
      <section class="box"><h2>Yorumlar (${s.comments.length})</h2>${s.comments.length ? s.comments.map(c => `<p style="padding:10px 0;border-bottom:1px solid var(--line)">${esc(c.comment)}<span class="sub hint">${A.fmtTime(c.submitted_at)} · ${esc(c.lang)}</span></p>`).join('') : '<p class="muted">Yorum yok.</p>'}</section>`
      : `<div class="empty">${ICON.info}<p>Henüz yanıt yok. Anket sayfası: <a href="../feedback.html" target="_blank" rel="noopener">feedback.html</a></p></div>`}`;
    view.querySelector('#csv').addEventListener('click', async () => {
      try { await A.download('GET', '/feedback.csv', 'anket.csv'); } catch (err) { A.toast(err.message, true); }
    });
  });

  /* ---------- Sistem ---------- */
  A.route('system', async view => {
    const [o, audit] = await Promise.all([A.get('/overview'), A.get('/audit?limit=100')]);
    view.innerHTML = A.head('Sistem ve OBS', 'Yedekleme, OBS senkron geçmişi ve işlem kayıtları.') + `
      <div class="box-grid two">
        <section class="box"><h2>Yedekleme</h2><p class="muted">Veri tabanının tutarlı bir kopyası sunucudaki backups/ klasörüne kaydedilir ve bilgisayarınıza indirilir.</p>
          <button class="btn btn-primary" id="backup">Yedek al ve indir</button></section>
        <section class="box"><h2>OBS</h2>
          <p class="muted">Durum: ${o.obs.enabled ? 'etkin' : 'kapalı'} · Token: ${o.obs.credentialsConfigured ? 'tanımlı' : 'tanımlı değil'} · Aralık: ${o.obs.intervalMinutes} dk</p>
          <button class="btn btn-ghost" id="sync">Şimdi kontrol et</button></section>
      </div>
      <section class="box"><h2>OBS senkron geçmişi</h2>${syncRunsTable(o.syncRuns)}</section>
      <section class="box"><h2>İşlem kayıtları (son 100)</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Zaman</th><th>Kim</th><th>İşlem</th><th>Kayıt</th><th>Ayrıntı</th></tr></thead><tbody>
        ${audit.map(a => `<tr><td>${A.fmtTime(a.at)}</td><td>${esc(a.actor)}</td><td><code>${esc(a.action)}</code></td><td>${esc(a.entity || '')}${a.entity_id ? ' #' + a.entity_id : ''}</td><td class="small">${esc((a.detail || '').slice(0, 160))}</td></tr>`).join('')}
      </tbody></table></div></section>`;
    view.querySelector('#backup').addEventListener('click', async e => {
      e.currentTarget.disabled = true;
      try { await A.download('POST', '/backup', 'smg-yedek.db'); A.toast('Yedek alındı'); } catch (err) { A.toast(err.message, true); }
      e.currentTarget.disabled = false;
    });
    view.querySelector('#sync').addEventListener('click', e => syncNow(e.currentTarget));
  });
})();
