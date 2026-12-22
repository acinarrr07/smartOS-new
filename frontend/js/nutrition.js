/*
 * Besin değeri, alerjen ve diyet motoru.
 * Kurallar backend/app/db/schema.sql içindeki v_dish_diet / v_dish_allergens ile aynıdır.
 *  - Porsiyon başı değer = Σ(malzeme gramajı × 100 g değeri / 100) / porsiyon sayısı
 *  - Bir besin için herhangi bir malzemenin değeri yoksa o besin null (uydurulmaz).
 *  - Vegan: tüm malzemeler 'plant'. Vejetaryen: hiçbiri 'meat_fish' veya 'unknown'.
 *  - Malzemesi olmayan yemek hiçbir diyet etiketi almaz; alerjen durumu "bilinmiyor".
 */
window.SMG = window.SMG || {};

SMG.nutrition = (function () {
  const KEYS = ['kcal', 'protein', 'carb', 'fat', 'fiber', 'salt'];

  // AB 1169/2011 Ek XIII referans alım değerleri (yetişkin, 2000 kcal). Lif için EFSA yeterli alım: 25 g.
  const REFERENCE = { kcal: 2000, protein: 50, carb: 260, fat: 70, fiber: 25, salt: 6 };

  const THRESHOLDS = { lowKcal: 300, highProtein: 20 }; // porsiyon başına

  const ALLERGEN_CODES = ['gluten', 'milk', 'egg', 'peanut', 'tree_nut', 'soy', 'fish',
    'crustacean', 'sesame', 'celery', 'mustard', 'sulphite', 'lupin', 'mollusc'];

  function compute(dish, ingredientDb) {
    const rows = (dish.ingredients || []).map(([key, grams]) => ({ key, grams, ing: ingredientDb[key] }));
    const hasRecipe = rows.length > 0 && dish.servings > 0;

    // Besin değerleri
    const perServing = {};
    const missingIngredients = new Set();
    KEYS.forEach((k, idx) => {
      if (!hasRecipe) { perServing[k] = null; return; }
      let total = 0, ok = true;
      rows.forEach(r => {
        const v = r.ing && r.ing.n ? r.ing.n[idx] : null;
        if (v == null || r.grams == null) { ok = false; missingIngredients.add(r.key); return; }
        total += r.grams * v / 100;
      });
      perServing[k] = ok ? total / dish.servings : null;
    });

    // Alerjenler (malzemeden gelen + yemek düzeyinde eklemeler; 'contains' baskın)
    const allergenMap = {};
    const add = (code, level) => {
      if (allergenMap[code] === 'contains') return;
      allergenMap[code] = level;
    };
    rows.forEach(r => (r.ing ? r.ing.allergens : []).forEach(a => add(a.code, a.level)));
    (dish.extraAllergens || []).forEach(a => add(a.code, a.level));
    const allergens = ALLERGEN_CODES.filter(c => allergenMap[c]).map(c => ({ code: c, level: allergenMap[c] }));

    // Diyet
    const unknownIngredient = rows.some(r => !r.ing);
    const diets = rows.map(r => (r.ing ? r.ing.diet : 'unknown'));
    // dietVaries: içeriği günlük değişen yemek (ör. salata büfesi) kesin diyet etiketi almaz
    const vegan = hasRecipe && !dish.dietVaries && !unknownIngredient && diets.every(d => d === 'plant');
    const vegetarian = hasRecipe && !dish.dietVaries && !unknownIngredient && diets.every(d => d === 'plant' || d === 'dairy_egg_honey');
    const noGlutenIngredients = hasRecipe && !unknownIngredient &&
      rows.every(r => r.ing.gluten === 'none') && !allergenMap.gluten;
    const glutenFreeVerified = noGlutenIngredients && !!dish.crossContactVerified;

    // Eksik alanlar (yönetici paneli / "bilgiler hazırlanıyor" durumu)
    const missingFields = [];
    if (!dish.photo) missingFields.push('photo');
    if (!rows.length) missingFields.push('ingredients');
    if (!(dish.steps && dish.steps.length)) missingFields.push('recipe');
    if (KEYS.some(k => perServing[k] == null)) missingFields.push('nutrition');
    if (!rows.length) missingFields.push('allergens');
    if (!(dish.en && dish.en.name)) missingFields.push('translation');

    const energy = perServing.kcal;
    const macroEnergy = (perServing.protein != null && perServing.carb != null && perServing.fat != null)
      ? { protein: perServing.protein * 4, carb: perServing.carb * 4, fat: perServing.fat * 9 } : null;

    return {
      perServing,
      complete: KEYS.every(k => perServing[k] != null),
      missingIngredients: [...missingIngredients],
      allergens,
      allergensKnown: hasRecipe && !unknownIngredient,
      diet: { vegan, vegetarian, noGlutenIngredients, glutenFreeVerified },
      lowKcal: energy != null && energy <= THRESHOLDS.lowKcal,
      highProtein: perServing.protein != null && perServing.protein >= THRESHOLDS.highProtein,
      macroEnergy,
      sources: [...new Set(rows.filter(r => r.ing).map(r => r.ing.source))],
      missingFields,
      portionRows: rows.map(r => ({
        key: r.key, ing: r.ing, recipeGrams: r.grams,
        perPortion: hasRecipe && r.grams != null ? r.grams / dish.servings : null
      }))
    };
  }

  /* Filtre durumu: { vegan, vegetarian, glutenFree, lowKcal, highProtein, allergenFree, exclude: [codes], q } */
  function matches(dish, calc, f, lang) {
    if (f.vegan && !calc.diet.vegan) return false;
    if (f.vegetarian && !calc.diet.vegetarian) return false;
    if (f.glutenFree && !calc.diet.noGlutenIngredients) return false;
    if (f.lowKcal && !calc.lowKcal) return false;
    if (f.highProtein && !calc.highProtein) return false;
    if (f.allergenFree && !(calc.allergensKnown && calc.allergens.length === 0)) return false;
    if (f.exclude && f.exclude.length) {
      if (!calc.allergensKnown) return false;
      if (calc.allergens.some(a => f.exclude.includes(a.code))) return false;
    }
    if (f.q) {
      const q = SMG.nutrition.normalize(f.q);
      const hay = SMG.nutrition.normalize([dish.tr.name, dish.en && dish.en.name].filter(Boolean).join(' '));
      if (!hay.includes(q)) return false;
    }
    return true;
  }

  // Türkçe duyarlı normalizasyon (arama ve ileride menü eşleştirme için)
  function normalize(s) {
    return String(s || '')
      .replace(/İ/g, 'i').replace(/I/g, 'ı')
      .toLocaleLowerCase('tr')
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/ı/g, 'i')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  function sumTotals(calcs) {
    const out = {}; let skipped = 0;
    KEYS.forEach(k => (out[k] = 0));
    calcs.forEach(c => {
      if (!c.complete) { skipped++; return; }
      KEYS.forEach(k => (out[k] += c.perServing[k]));
    });
    return { totals: out, skipped, counted: calcs.length - skipped };
  }

  return { KEYS, REFERENCE, THRESHOLDS, ALLERGEN_CODES, compute, matches, normalize, sumTotals };
})();
