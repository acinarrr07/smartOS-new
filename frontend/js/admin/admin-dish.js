/* Yemek düzenleyici: temel bilgiler, malzemeler (canlı besin önizlemesi), tarif, alerjen ekleri, fotoğraflar, öneriler */
(function () {
  const A = ADM, esc = A.esc, ICON = A.ICON;
  const ALG = SMG.nutrition.ALLERGEN_CODES;
  const PHASE = { prep: 'Hazırlık', cook: 'Pişirme', serve: 'Servis' };
  const STATUS_OPTS = { incomplete: 'Eksik veri', review: 'Kontrol bekliyor', approved: 'Onaylı (sitede tam bilgiyle)' };

  A.route('dish', async (view, id) => {
    const isNew = id === 'new';
    const [ings, detail] = await Promise.all([A.get('/ingredients'), isNew ? null : A.get('/dishes/' + id)]);
    const ingById = Object.fromEntries(ings.map(i => [String(i.id), i]));
    // SMG.nutrition.compute biçiminde malzeme sözlüğü (canlı önizleme için)
    const ingDb = Object.fromEntries(ings.map(i => [String(i.id), { tr: i.tr, en: i.en, diet: i.diet, gluten: i.gluten, allergens: i.allergens, n: i.n, source: i.source }]));

    const d = isNew ? { name_tr: '', name_en: '', category: 'main', description_tr: '', description_en: '', portion_g: null,
      recipe_servings: 10, prep_min: null, cook_min: null, gluten_cross_contact_verified: 0, status: 'incomplete', is_sample: 0 } : detail.dish;
    const state = {
      ingredients: isNew ? [] : detail.ingredients.map(r => ({ id: String(r.ingredient_id), g: r.amount_g })),
      steps: isNew ? [] : detail.steps.map(s => ({ ...s })),
      overrides: Object.fromEntries((isNew ? [] : detail.overrides).map(o => [o.code, o.level]))
    };
    const sugg = isNew ? { duplicates: [], samples: [] } : detail.suggestions;

    view.innerHTML = A.head(isNew ? 'Yeni yemek' : d.name_tr,
      isNew ? 'Kaydettikten sonra fotoğraf ekleyebilirsiniz.' : `${A.STATUS_TR[d.status]}${d.is_sample ? ' · ÖRNEK VERİ' : ''}${detail.aliases.length > 1 ? ' · Menüdeki yazılışlar: ' + detail.aliases.join(', ') : ''}`,
      `${!isNew && d.status !== 'archived' ? `<a class="btn btn-ghost btn-sm" href="../dish.html?id=${encodeURIComponent(d.slug)}" target="_blank" rel="noopener">Sitede gör</a>` : ''}
       <a class="btn btn-ghost btn-sm" href="#/dishes">Yemekler</a>`) + `
      ${d.is_sample ? `<div class="notice" style="margin-bottom:16px">${ICON.info}<span>Bu bir örnek veri kaydıdır; gerçek menülere bağlanmaz. Gerçek bir yemeğe kopyalamak için o yemeğin sayfasında “Örnek veriden doldur”u kullanın.</span></div>` : ''}
      <div id="suggest"></div>
      <div class="box-grid main-side">
        <form class="form" id="f" novalidate>
          <section class="box"><h2>Temel bilgiler</h2>
            <div class="form-grid">
              <label class="f"><span>Türkçe ad *</span><input name="name_tr" maxlength="120" value="${esc(d.name_tr)}" required></label>
              <label class="f"><span>İngilizce ad</span><input name="name_en" maxlength="120" value="${esc(d.name_en || '')}" placeholder="Gastronomik karşılık"></label>
              <label class="f"><span>Kategori</span><select name="category">${A.CAT.map(c => `<option value="${c}"${c === d.category ? ' selected' : ''}>${esc(A.catName(c))}</option>`).join('')}</select></label>
              <label class="f"><span>Durum</span><select name="status">${Object.entries(STATUS_OPTS).map(([k, v]) => `<option value="${k}"${k === d.status ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
              <label class="f wide"><span>Açıklama (TR)</span><textarea name="description_tr" maxlength="1000">${esc(d.description_tr || '')}</textarea></label>
              <label class="f wide"><span>Açıklama (EN)</span><textarea name="description_en" maxlength="1000">${esc(d.description_en || '')}</textarea></label>
              <label class="f"><span>Porsiyon (g)</span><input name="portion_g" inputmode="decimal" value="${d.portion_g ?? ''}"></label>
              <label class="f"><span>Tarif kaç porsiyonluk</span><input name="recipe_servings" inputmode="numeric" value="${d.recipe_servings ?? ''}"></label>
              <label class="f"><span>Hazırlık (dk)</span><input name="prep_min" inputmode="numeric" value="${d.prep_min ?? ''}"></label>
              <label class="f"><span>Pişirme (dk)</span><input name="cook_min" inputmode="numeric" value="${d.cook_min ?? ''}"></label>
            </div>
          </section>

          <section class="box"><h2>Malzemeler</h2>
            <p class="muted">Gramajlar tarifin tamamı içindir (yukarıdaki porsiyon sayısı kadar). Su yazılmaz. Listede olmayan malzeme için <a href="#/ingredient/new" target="_blank" rel="noopener">yeni malzeme</a> ekleyip sayfayı yenileyin.</p>
            <div class="rows" id="ing-rows"></div>
            <p style="margin-top:10px"><button class="btn btn-ghost btn-sm" type="button" id="add-ing">+ Malzeme ekle</button></p>
          </section>

          <section class="box"><h2>Tahmini tarif</h2>
            <p class="muted">Sitede “tahmini tarif, kurumun reçetesi değildir” uyarısıyla gösterilir.</p>
            <div class="rows" id="step-rows"></div>
            <p style="margin-top:10px"><button class="btn btn-ghost btn-sm" type="button" id="add-step">+ Adım ekle</button></p>
          </section>

          <section class="box"><h2>Alerjenler ve çapraz bulaşma</h2>
            <p class="muted">Malzemelerden gelen alerjenler otomatik hesaplanır ve kaldırılamaz. Buradan yalnızca ek uyarı (ör. ortak fritöz → “içerebilir”) eklenebilir.</p>
            <div class="alg-edit" id="alg"></div>
            <label class="check" style="margin-top:12px"><input type="checkbox" name="gluten_cross_contact_verified"${d.gluten_cross_contact_verified ? ' checked' : ''}>
              Mutfakta gluten çapraz bulaşması kontrol edildi (yalnızca bu işaretliyse ve malzemelerde gluten yoksa “Glutensiz” yazılır)</label>
          </section>

          ${isNew ? '' : `<section class="box"><h2>Fotoğraflar</h2>
            <p class="muted">Gerçek yemekhane fotoğrafı tercih edilir ve otomatik olarak ana fotoğraf olur. AI ile yalnızca ışık/renk/arka plan iyileştirilebilir; yemeğin içeriği değiştirilmemelidir. JPEG, PNG veya WebP, en fazla 8 MB.</p>
            <div class="photos" id="photos"></div>
            <div class="form-grid" style="margin-top:14px">
              <label class="f"><span>Dosya</span><input type="file" id="ph-file" accept="image/jpeg,image/png,image/webp"></label>
              <label class="f"><span>Kaynak</span><select id="ph-source"><option value="cafeteria">Yemekhane fotoğrafı (gerçek)</option><option value="representative">Temsilî görsel</option></select></label>
              <label class="f"><span>Çekim tarihi</span><input type="date" id="ph-date"></label>
              <label class="f"><span>Çeken / kaynak ve lisans</span><input id="ph-credit" maxlength="120"></label>
              <label class="check f wide"><input type="checkbox" id="ph-ai"> AI ile iyileştirildi</label>
              <label class="f wide"><span>AI ile yapılan işlem (zorunlu, AI seçiliyse)</span><input id="ph-note" maxlength="300" placeholder="ör. ışık ve beyaz dengesi düzeltildi"></label>
            </div>
            <p style="margin-top:10px"><button class="btn btn-ghost btn-sm" type="button" id="ph-up">Fotoğraf yükle</button></p>
          </section>`}

          <div class="admin-actions">
            <button class="btn btn-primary" type="submit">Kaydet</button>
            ${!isNew ? `<button class="btn btn-ghost" type="button" id="delete">${detail.menus.length ? 'Arşivle' : 'Sil'}</button>` : ''}
          </div>
          <p class="form-error" id="err" hidden></p>
        </form>

        <aside class="preview"><section class="box"><h2>Canlı önizleme</h2><p class="muted">Kaydetmeden önce hesaplanan değerler (porsiyon başına).</p><div id="pv"></div></section>
          ${!isNew && detail.menus.length ? `<section class="box"><h2>Menülerde</h2>${detail.menus.map(m => `<p class="small"><a href="#/menu/${m.menu_id}">${A.fmtDate(m.serve_date)}</a> — ${esc(m.raw_text)}</p>`).join('')}</section>` : ''}
        </aside>
      </div>`;

    const f = view.querySelector('#f');
    const ingOptions = sel => `<option value="">Malzeme seçin…</option>` + ings.map(i =>
      `<option value="${i.id}"${String(i.id) === sel ? ' selected' : ''}>${esc(i.tr)}${i.n ? '' : ' (besin değeri yok)'}</option>`).join('');

    /* ---- Öneriler ---- */
    function drawSuggest() {
      const box = view.querySelector('#suggest');
      if (d.is_sample || (!sugg.duplicates.length && !sugg.samples.length)) { box.innerHTML = ''; return; }
      box.innerHTML = `<section class="box" style="border-color:var(--warn)"><h2>Öneriler</h2>
        ${sugg.samples.length ? `<p class="muted">Örnek veride benzer kayıt var. Malzeme, tarif ve açıklamayı buradan kopyalayabilirsiniz; besin değerleri “örnek (doğrulanmadı)” olarak işaretli kalır ve durum “kontrol bekliyor” olur.</p>
          ${sugg.samples.map(s => `<p><button class="btn btn-ghost btn-sm" type="button" data-adopt="${s.id}">Örnek veriden doldur: ${esc(s.name)}</button> <span class="hint">benzerlik ${Math.round(s.score * 100)}%</span></p>`).join('')}` : ''}
        ${sugg.duplicates.length ? `<p class="muted" style="margin-top:10px">Aynı yemek ayrı bir kayıt olarak açılmış olabilir. Birleştirirseniz bu kaydın menü kalemleri ve yazılışları seçtiğiniz kayda taşınır ve bu kayıt silinir.</p>
          ${sugg.duplicates.map(s => `<p><button class="btn btn-ghost btn-sm" type="button" data-merge="${s.id}">Şununla birleştir: ${esc(s.name)}</button> ${A.st(s.status)} <span class="hint">benzerlik ${Math.round(s.score * 100)}%</span></p>`).join('')}` : ''}
      </section>`;
      box.querySelectorAll('[data-adopt]').forEach(b => b.addEventListener('click', async () => {
        const has = state.ingredients.length > 0;
        if (has && !confirm('Bu yemeğin mevcut malzeme, tarif ve alerjen ekleri örnek veriyle değiştirilecek. Devam edilsin mi?')) return;
        try { await A.post(`/dishes/${id}/adopt`, { target_id: Number(b.dataset.adopt), overwrite: has }); A.toast('Örnek veriden dolduruldu; kontrol edip onaylayın'); A.render(); }
        catch (err) { A.toast(err.message, true); }
      }));
      box.querySelectorAll('[data-merge]').forEach(b => b.addEventListener('click', async () => {
        if (!confirm(`“${d.name_tr}” kaydı seçilen yemekle birleştirilecek ve bu kayıt silinecek. Emin misiniz?`)) return;
        try { await A.post(`/dishes/${id}/merge`, { target_id: Number(b.dataset.merge) }); A.toast('Birleştirildi'); location.hash = '#/dish/' + b.dataset.merge; }
        catch (err) { A.toast(err.message, true); }
      }));
    }

    /* ---- Malzeme satırları ---- */
    function drawIngredients() {
      const servings = A.intOrNull(f.elements.recipe_servings.value);
      view.querySelector('#ing-rows').innerHTML = state.ingredients.length ? state.ingredients.map((r, i) => `
        <div class="row-edit" data-i="${i}">
          <select class="inp" data-k="id" aria-label="Malzeme">${ingOptions(r.id)}</select>
          <input class="inp" data-k="g" inputmode="decimal" placeholder="gram" value="${r.g ?? ''}" aria-label="Gramaj">
          <span class="calc">${r.g && servings ? (Math.round(r.g / servings * 10) / 10).toString().replace('.', ',') + ' g/porsiyon' : ''}</span>
          <button class="icon-sm" type="button" data-rm-ing="${i}" aria-label="Kaldır">${ICON.x}</button>
        </div>`).join('') : '<p class="muted small">Henüz malzeme yok.</p>';
    }
    view.querySelector('#ing-rows').addEventListener('input', e => {
      const row = e.target.closest('[data-i]'); if (!row) return;
      const r = state.ingredients[row.dataset.i];
      if (e.target.dataset.k === 'id') r.id = e.target.value; else r.g = A.numOrNull(e.target.value);
      if (e.target.dataset.k === 'id') drawIngredients();
      else { const c = row.querySelector('.calc'); const sv = A.intOrNull(f.elements.recipe_servings.value); c.textContent = r.g && sv ? (Math.round(r.g / sv * 10) / 10).toString().replace('.', ',') + ' g/porsiyon' : ''; }
      drawAllergens(); preview();
    });
    view.querySelector('#ing-rows').addEventListener('click', e => {
      const b = e.target.closest('[data-rm-ing]'); if (!b) return;
      state.ingredients.splice(Number(b.dataset.rmIng), 1); drawIngredients(); drawAllergens(); preview();
    });
    view.querySelector('#add-ing').addEventListener('click', () => { state.ingredients.push({ id: '', g: null }); drawIngredients(); });

    /* ---- Tarif adımları ---- */
    function drawSteps() {
      view.querySelector('#step-rows').innerHTML = state.steps.length ? state.steps.map((s, i) => `
        <div class="step-edit" data-s="${i}">
          <div class="step-top">
            <select class="inp" data-k="phase">${Object.entries(PHASE).map(([k, v]) => `<option value="${k}"${k === s.phase ? ' selected' : ''}>${i + 1}. ${v}</option>`).join('')}</select>
            <input class="inp" data-k="temperature_c" inputmode="numeric" placeholder="°C (isteğe bağlı)" value="${s.temperature_c ?? ''}">
            <input class="inp" data-k="duration_min" inputmode="numeric" placeholder="Süre dk (isteğe bağlı)" value="${s.duration_min ?? ''}">
            <span class="mini-btns">
              <button class="icon-sm" type="button" data-mv="-1" aria-label="Yukarı" ${i === 0 ? 'disabled' : ''}>↑</button>
              <button class="icon-sm" type="button" data-mv="1" aria-label="Aşağı" ${i === state.steps.length - 1 ? 'disabled' : ''}>↓</button>
              <button class="icon-sm" type="button" data-rm-step aria-label="Sil">${ICON.x}</button></span>
          </div>
          <textarea class="inp" data-k="text_tr" placeholder="Adım (TR) *" maxlength="1000">${esc(s.text_tr || '')}</textarea>
          <textarea class="inp" data-k="text_en" placeholder="Step (EN)" maxlength="1000">${esc(s.text_en || '')}</textarea>
        </div>`).join('') : '<p class="muted small">Henüz adım yok.</p>';
    }
    view.querySelector('#step-rows').addEventListener('input', e => {
      const row = e.target.closest('[data-s]'); if (!row) return;
      const s = state.steps[row.dataset.s], k = e.target.dataset.k;
      s[k] = (k === 'temperature_c' || k === 'duration_min') ? A.intOrNull(e.target.value) : e.target.value;
      preview();
    });
    view.querySelector('#step-rows').addEventListener('click', e => {
      const row = e.target.closest('[data-s]'); if (!row) return;
      const i = Number(row.dataset.s);
      if (e.target.closest('[data-rm-step]')) state.steps.splice(i, 1);
      else if (e.target.closest('[data-mv]')) {
        const j = i + Number(e.target.closest('[data-mv]').dataset.mv);
        [state.steps[i], state.steps[j]] = [state.steps[j], state.steps[i]];
      } else return;
      drawSteps(); preview();
    });
    view.querySelector('#add-step').addEventListener('click', () => { state.steps.push({ phase: 'cook', text_tr: '', text_en: '' }); drawSteps(); });

    /* ---- Alerjenler ---- */
    function derivedAllergens() {
      const m = {};
      state.ingredients.forEach(r => (ingById[r.id] ? ingById[r.id].allergens : []).forEach(a => { if (m[a.code] !== 'contains') m[a.code] = a.level; }));
      return m;
    }
    function drawAllergens() {
      const der = derivedAllergens();
      view.querySelector('#alg').innerHTML = ALG.map(c => `<label><span>${esc(A.algName(c))}${der[c] ? `<span class="derived"> · malzemeden: ${der[c] === 'contains' ? 'içerir' : 'içerebilir'}</span>` : ''}</span>
        <select class="inp" data-alg="${c}"><option value="">Ek uyarı yok</option>
          <option value="may_contain"${state.overrides[c] === 'may_contain' ? ' selected' : ''}>İçerebilir (eser)</option>
          <option value="contains"${state.overrides[c] === 'contains' ? ' selected' : ''}>İçerir</option></select></label>`).join('');
    }
    view.querySelector('#alg').addEventListener('change', e => {
      const c = e.target.dataset.alg; if (!c) return;
      if (e.target.value) state.overrides[c] = e.target.value; else delete state.overrides[c];
      preview();
    });

    /* ---- Fotoğraflar ---- */
    function drawPhotos() {
      const box = view.querySelector('#photos'); if (!box) return;
      box.innerHTML = detail.photos.length ? detail.photos.map(p => `<div class="photo${p.is_primary ? ' primary' : ''}">
        <img src="/media/photos/${encodeURIComponent(p.file_name)}" alt="" loading="lazy">
        <div class="meta"><div class="badges">${p.is_primary ? '<span class="badge vegan">Ana fotoğraf</span>' : ''}
          <span class="badge">${p.source === 'cafeteria' ? 'Yemekhane' : 'Temsilî'}</span>${p.ai_enhanced ? '<span class="badge light">AI iyileştirme</span>' : ''}</div>
          <span>${p.taken_at ? A.fmtDate(p.taken_at) : 'Tarih yok'}${p.credit ? ' · ' + esc(p.credit) : ''}</span>
          ${p.enhancement_note ? `<span class="hint">${esc(p.enhancement_note)}</span>` : ''}
          <span class="mini-btns">${p.is_primary ? '' : `<button class="btn btn-ghost btn-sm" type="button" data-primary="${p.id}">Ana yap</button>`}
            <button class="btn btn-ghost btn-sm" type="button" data-rm-photo="${p.id}">Sil</button></span></div></div>`).join('')
        : '<p class="muted small">Fotoğraf yok. Sitede “Fotoğraf bekleniyor” görseli gösterilir.</p>';
    }
    if (!isNew) {
      view.querySelector('#photos').addEventListener('click', async e => {
        const pr = e.target.closest('[data-primary]'), rm = e.target.closest('[data-rm-photo]');
        try {
          if (pr) { await A.post(`/photos/${pr.dataset.primary}/primary`, {}); A.toast('Ana fotoğraf değişti'); A.render(); }
          if (rm && confirm('Fotoğraf kalıcı olarak silinecek. Emin misiniz?')) { await A.del('/photos/' + rm.dataset.rmPhoto); A.toast('Fotoğraf silindi'); A.render(); }
        } catch (err) { A.toast(err.message, true); }
      });
      view.querySelector('#ph-up').addEventListener('click', async e => {
        const file = view.querySelector('#ph-file').files[0];
        if (!file) { A.toast('Önce bir fotoğraf seçin', true); return; }
        if (file.size > 8 * 1024 * 1024) { A.toast('Fotoğraf 8 MB\'tan büyük olamaz', true); return; }
        const ai = view.querySelector('#ph-ai').checked, note = view.querySelector('#ph-note').value.trim();
        if (ai && !note) { A.toast('AI ile yapılan işlemi açıklayın', true); return; }
        const qs = new URLSearchParams({ source: view.querySelector('#ph-source').value, ai_enhanced: ai });
        const dt = view.querySelector('#ph-date').value, cr = view.querySelector('#ph-credit').value.trim();
        if (dt) qs.set('taken_at', dt); if (cr) qs.set('credit', cr); if (note) qs.set('enhancement_note', note);
        e.currentTarget.disabled = true;
        try { await A.post(`/dishes/${id}/photos?${qs}`, file, file.type || 'application/octet-stream'); A.toast('Fotoğraf yüklendi'); A.render(); }
        catch (err) { A.toast(err.message, true); e.currentTarget.disabled = false; }
      });
    }

    /* ---- Canlı önizleme (sitedekiyle aynı hesap) ---- */
    function preview() {
      const dish = {
        servings: A.intOrNull(f.elements.recipe_servings.value), photo: (detail && detail.photos.length) ? {} : null,
        steps: state.steps.filter(s => (s.text_tr || '').trim()), en: { name: A.strOrNull(f.elements.name_en.value) },
        crossContactVerified: f.elements.gluten_cross_contact_verified.checked,
        ingredients: state.ingredients.filter(r => r.id).map(r => [r.id, r.g]),
        extraAllergens: Object.entries(state.overrides).map(([code, level]) => ({ code, level }))
      };
      const c = SMG.nutrition.compute(dish, ingDb);
      const tags = [];
      if (c.diet.vegan) tags.push('Vegan'); else if (c.diet.vegetarian) tags.push('Vejetaryen');
      if (c.diet.glutenFreeVerified) tags.push('Glutensiz'); else if (c.diet.noGlutenIngredients) tags.push('Gluten içermeyen malzeme');
      view.querySelector('#pv').innerHTML = `${SMG.ui.nutrientCells(c.perServing)}
        <p class="small"><b>Etiketler:</b> ${tags.join(', ') || '—'}</p>
        <p class="small"><b>Alerjenler:</b> ${c.allergensKnown ? (c.allergens.map(a => esc(A.algName(a.code)) + (a.level === 'may_contain' ? ' (içerebilir)' : '')).join(', ') || 'yok') : 'malzeme yok'}</p>
        ${c.missingIngredients.length ? `<p class="small" style="color:var(--danger)">Besin verisi/gramajı eksik: ${c.missingIngredients.map(k => esc(ingById[k] ? ingById[k].tr : k)).join(', ')}</p>` : ''}
        <p class="small"><b>Onay için eksik:</b> ${[!c.portionRows.length && 'malzeme', !dish.steps.length && 'tarif', !c.complete && 'besin değeri', !dish.en.name && 'İngilizce ad'].filter(Boolean).join(', ') || 'yok — onaylanabilir'}</p>`;
    }
    f.addEventListener('input', e => {
      if (['recipe_servings', 'name_en', 'gluten_cross_contact_verified'].includes(e.target.name)) { if (e.target.name === 'recipe_servings') drawIngredients(); preview(); }
    });

    /* ---- Kaydet / sil ---- */
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const err = view.querySelector('#err'); err.hidden = true;
      const v = n => f.elements[n].value;
      const nums = { portion_g: A.numOrNull(v('portion_g')), recipe_servings: A.intOrNull(v('recipe_servings')), prep_min: A.intOrNull(v('prep_min')), cook_min: A.intOrNull(v('cook_min')) };
      const problems = [];
      if (!v('name_tr').trim()) problems.push('Türkçe ad gerekli');
      Object.entries(nums).forEach(([k, x]) => { if (x != null && (isNaN(x) || x < 0)) problems.push(k + ' geçersiz'); });
      if (state.ingredients.some(r => !r.id)) problems.push('Seçilmemiş malzeme satırı var');
      if (state.ingredients.some(r => r.g != null && (isNaN(r.g) || r.g <= 0))) problems.push('Gramaj pozitif sayı olmalı');
      if (state.steps.some(s => !(s.text_tr || '').trim())) problems.push('Boş tarif adımı var');
      if (problems.length) { err.textContent = problems.join(' · '); err.hidden = false; return; }
      const body = {
        name_tr: v('name_tr').trim(), name_en: A.strOrNull(v('name_en')), category: v('category'), status: v('status'),
        description_tr: A.strOrNull(v('description_tr')), description_en: A.strOrNull(v('description_en')), ...nums,
        gluten_cross_contact_verified: f.elements.gluten_cross_contact_verified.checked,
        ingredients: state.ingredients.map(r => ({ ingredient_id: Number(r.id), amount_g: r.g })),
        steps: state.steps.map(s => ({ phase: s.phase, text_tr: s.text_tr.trim(), text_en: A.strOrNull(s.text_en), temperature_c: s.temperature_c ?? null, duration_min: s.duration_min ?? null })),
        overrides: Object.entries(state.overrides).map(([code, level]) => ({ code, level }))
      };
      const btn = f.querySelector('button[type=submit]'); btn.disabled = true;
      try {
        const r = isNew ? await A.post('/dishes', body) : await A.put('/dishes/' + id, body);
        A.toast('Kaydedildi');
        if (isNew) location.hash = '#/dish/' + r.id; else A.render();
      } catch (ex) { err.textContent = ex.message; err.hidden = false; btn.disabled = false; }
    });
    const delBtn = view.querySelector('#delete');
    if (delBtn) delBtn.addEventListener('click', async () => {
      const archive = detail.menus.length > 0;
      if (!confirm(archive ? `“${d.name_tr}” geçmiş menülerde kullanıldığı için silinmeyecek, arşivlenecek (sitede listelenmez). Devam edilsin mi?`
        : `“${d.name_tr}” ve fotoğrafları kalıcı olarak silinecek. Emin misiniz?`)) return;
      try { const r = await A.del('/dishes/' + id); A.toast(r.result === 'archived' ? 'Arşivlendi' : 'Silindi'); location.hash = '#/dishes'; }
      catch (ex) { A.toast(ex.message, true); }
    });

    drawSuggest(); drawIngredients(); drawSteps(); drawAllergens(); drawPhotos(); preview();
  });
})();
