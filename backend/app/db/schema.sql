-- =====================================================================
-- SmartOS — Veri tabanı şeması (SQLite 3, PostgreSQL'e taşınabilir)
-- Aşama 1 tasarımı · 30.11.2026
--
-- Kurallar:
--   * Bilinmeyen besin değeri NULL'dır, 0 DEĞİL.
--   * Menü verisi (menus, menu_items) yemek veri tabanından (dishes ...) ayrıdır.
--   * is_sample = 1 olan kayıtlar örnek veridir ve arayüzde öyle işaretlenir.
-- =====================================================================

PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

-- ---------------------------------------------------------------------
-- 1. Yemekler
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS dishes (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    slug             TEXT    NOT NULL UNIQUE,           -- 'et-yahnisi'
    name_tr          TEXT    NOT NULL,
    name_en          TEXT,
    category         TEXT    NOT NULL DEFAULT 'other'
                     CHECK (category IN ('soup','main','side','salad','dessert',
                                         'drink','bread','vegetarian_main','other')),
    description_tr   TEXT,
    description_en   TEXT,
    portion_g        REAL    CHECK (portion_g IS NULL OR portion_g > 0),   -- 1 porsiyon gramajı
    recipe_servings  INTEGER CHECK (recipe_servings IS NULL OR recipe_servings > 0), -- malzeme listesi kaç porsiyonluk
    prep_min         INTEGER CHECK (prep_min IS NULL OR prep_min >= 0),
    cook_min         INTEGER CHECK (cook_min IS NULL OR cook_min >= 0),
    recipe_is_estimate INTEGER NOT NULL DEFAULT 1 CHECK (recipe_is_estimate IN (0,1)),
    gluten_cross_contact_verified INTEGER NOT NULL DEFAULT 0
                     CHECK (gluten_cross_contact_verified IN (0,1)),  -- yönetici çapraz bulaşmayı doğruladı mı
    status           TEXT    NOT NULL DEFAULT 'incomplete'
                     CHECK (status IN ('incomplete','review','approved','archived')),
    is_sample        INTEGER NOT NULL DEFAULT 0 CHECK (is_sample IN (0,1)),
    created_at       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    updated_at       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_dishes_status ON dishes(status);

-- Eşleştirme için takma adlar (PDF'te yazılış biçimleri). alias_norm: normalize edilmiş metin.
CREATE TABLE IF NOT EXISTS dish_aliases (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    dish_id     INTEGER NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
    alias_raw   TEXT    NOT NULL,
    alias_norm  TEXT    NOT NULL UNIQUE,     -- bir yazılış yalnızca bir yemeğe gider
    source      TEXT    NOT NULL DEFAULT 'admin' CHECK (source IN ('admin','auto_exact','seed')),
    created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- ---------------------------------------------------------------------
-- 2. Malzemeler ve besin değerleri (100 g başına)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ingredients (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name_tr     TEXT    NOT NULL UNIQUE,
    name_en     TEXT,
    diet_class  TEXT    NOT NULL DEFAULT 'unknown'
                CHECK (diet_class IN ('plant','dairy_egg_honey','meat_fish','unknown')),
    gluten      TEXT    NOT NULL DEFAULT 'unknown'
                CHECK (gluten IN ('none','contains','may_contain','unknown')),
    created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    updated_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS ingredient_nutrients (
    ingredient_id  INTEGER PRIMARY KEY REFERENCES ingredients(id) ON DELETE CASCADE,
    energy_kcal    REAL CHECK (energy_kcal IS NULL OR energy_kcal >= 0),
    protein_g      REAL CHECK (protein_g   IS NULL OR protein_g   >= 0),
    carb_g         REAL CHECK (carb_g      IS NULL OR carb_g      >= 0),
    fat_g          REAL CHECK (fat_g       IS NULL OR fat_g       >= 0),
    fiber_g        REAL CHECK (fiber_g     IS NULL OR fiber_g     >= 0),
    salt_g         REAL CHECK (salt_g      IS NULL OR salt_g      >= 0),
    -- 'sample_unverified': örnek veri, henüz bir kaynakla doğrulanmadı
    source         TEXT NOT NULL CHECK (source IN ('TurKomp','USDA_FDC','label','manual_estimate','sample_unverified')),
    source_ref     TEXT,            -- TürKomp gıda kodu, FDC ID vb.
    note           TEXT,            -- ör. 'tuz = sodyum x 2.5'
    verified_by    INTEGER REFERENCES admin_users(id),
    updated_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- ---------------------------------------------------------------------
-- 3. Alerjenler (AB 1169/2011 Ek II — 14 alerjen)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS allergens (
    code     TEXT PRIMARY KEY,
    name_tr  TEXT NOT NULL,
    name_en  TEXT NOT NULL
);
INSERT OR IGNORE INTO allergens (code, name_tr, name_en) VALUES
    ('gluten',     'Gluten içeren tahıllar',        'Cereals containing gluten'),
    ('milk',       'Süt ve süt ürünleri',            'Milk'),
    ('egg',        'Yumurta',                        'Eggs'),
    ('peanut',     'Yer fıstığı',                    'Peanuts'),
    ('tree_nut',   'Sert kabuklu yemişler',          'Tree nuts'),
    ('soy',        'Soya',                           'Soybeans'),
    ('fish',       'Balık',                          'Fish'),
    ('crustacean', 'Kabuklu deniz ürünleri',         'Crustaceans'),
    ('sesame',     'Susam',                          'Sesame'),
    ('celery',     'Kereviz',                        'Celery'),
    ('mustard',    'Hardal',                         'Mustard'),
    ('sulphite',   'Kükürt dioksit ve sülfitler',    'Sulphur dioxide and sulphites'),
    ('lupin',      'Acı bakla',                      'Lupin'),
    ('mollusc',    'Yumuşakçalar',                   'Molluscs');

CREATE TABLE IF NOT EXISTS ingredient_allergens (
    ingredient_id  INTEGER NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
    allergen_code  TEXT    NOT NULL REFERENCES allergens(code),
    level          TEXT    NOT NULL DEFAULT 'contains' CHECK (level IN ('contains','may_contain')),
    PRIMARY KEY (ingredient_id, allergen_code)
);

-- Yemek düzeyinde EK alerjen (ör. ortak fritöz → 'may_contain').
-- Malzemeden gelen alerjeni KALDIRMAK için kullanılamaz.
CREATE TABLE IF NOT EXISTS dish_allergen_overrides (
    dish_id        INTEGER NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
    allergen_code  TEXT    NOT NULL REFERENCES allergens(code),
    level          TEXT    NOT NULL CHECK (level IN ('contains','may_contain')),
    note           TEXT,
    added_by       INTEGER REFERENCES admin_users(id),
    created_at     TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    PRIMARY KEY (dish_id, allergen_code)
);

-- ---------------------------------------------------------------------
-- 4. Yemek ↔ malzeme, tarif
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS dish_ingredients (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    dish_id        INTEGER NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
    ingredient_id  INTEGER NOT NULL REFERENCES ingredients(id),
    amount_g       REAL    CHECK (amount_g IS NULL OR amount_g > 0),  -- recipe_servings porsiyon için toplam
    position       INTEGER NOT NULL DEFAULT 0,
    note_tr        TEXT,
    note_en        TEXT,
    UNIQUE (dish_id, ingredient_id)
);

CREATE TABLE IF NOT EXISTS recipe_steps (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    dish_id        INTEGER NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
    step_no        INTEGER NOT NULL,
    phase          TEXT    NOT NULL CHECK (phase IN ('prep','cook','serve')),
    text_tr        TEXT    NOT NULL,
    text_en        TEXT,
    temperature_c  INTEGER CHECK (temperature_c IS NULL OR temperature_c BETWEEN 0 AND 400),
    duration_min   INTEGER CHECK (duration_min IS NULL OR duration_min >= 0),
    UNIQUE (dish_id, step_no)
);

-- Hesaplanmış porsiyon başı değerler (önbellek). Malzeme/gramaj değişince yeniden hesaplanır.
CREATE TABLE IF NOT EXISTS dish_nutrition (
    dish_id          INTEGER PRIMARY KEY REFERENCES dishes(id) ON DELETE CASCADE,
    energy_kcal      REAL,
    protein_g        REAL,
    carb_g           REAL,
    fat_g            REAL,
    fiber_g          REAL,
    salt_g           REAL,
    missing_count    INTEGER NOT NULL DEFAULT 0,   -- besin verisi veya gramajı eksik malzeme sayısı
    sources          TEXT,                          -- JSON dizi: ["TurKomp","USDA_FDC"]
    is_estimate      INTEGER NOT NULL DEFAULT 1 CHECK (is_estimate IN (0,1)),
    computed_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- ---------------------------------------------------------------------
-- 5. Fotoğraflar
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS dish_photos (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    dish_id           INTEGER NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
    file_name         TEXT    NOT NULL UNIQUE,      -- data/photos/ altında
    taken_at          TEXT,                          -- çekim tarihi (YYYY-MM-DD)
    source            TEXT    NOT NULL CHECK (source IN ('cafeteria','representative')),
    credit            TEXT,                          -- çeken kişi / görsel kaynağı ve lisansı
    ai_enhanced       INTEGER NOT NULL DEFAULT 0 CHECK (ai_enhanced IN (0,1)),
    enhancement_note  TEXT,                          -- ör. 'ışık ve beyaz dengesi düzeltildi'
    is_primary        INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0,1)),
    uploaded_at       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
-- Her yemek için en fazla bir birincil fotoğraf
CREATE UNIQUE INDEX IF NOT EXISTS uq_dish_primary_photo
    ON dish_photos(dish_id) WHERE is_primary = 1;

-- ---------------------------------------------------------------------
-- 6. Menüler (OBS / manuel yükleme / örnek)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS menus (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    obs_menu_id     INTEGER UNIQUE,                 -- OBS data.id (manuel yüklemede NULL)
    title           TEXT    NOT NULL,
    week_start      TEXT    NOT NULL,               -- YYYY-MM-DD
    week_end        TEXT    NOT NULL,
    source          TEXT    NOT NULL CHECK (source IN ('obs','manual_upload','sample')),
    file_path       TEXT,                            -- data/menus/...
    file_sha256     TEXT    UNIQUE,                  -- aynı PDF tekrar işlenmez
    obs_updated_at  TEXT,                            -- OBS data.updated_at
    parse_method    TEXT    CHECK (parse_method IS NULL OR parse_method IN ('text','table','ocr','manual')),
    status          TEXT    NOT NULL DEFAULT 'fetched'
                    CHECK (status IN ('fetched','parsed','needs_review','published','failed')),
    fetched_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    published_at    TEXT,
    CHECK (week_end >= week_start)
);
CREATE INDEX IF NOT EXISTS idx_menus_week ON menus(week_start, week_end);

CREATE TABLE IF NOT EXISTS menu_items (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    menu_id          INTEGER NOT NULL REFERENCES menus(id) ON DELETE CASCADE,
    serve_date       TEXT    NOT NULL,              -- YYYY-MM-DD
    meal             TEXT    NOT NULL DEFAULT 'lunch' CHECK (meal IN ('breakfast','lunch','dinner')),
    position         INTEGER NOT NULL,              -- PDF'teki sıra
    raw_text         TEXT    NOT NULL,              -- PDF'te yazan, aynen
    norm_text        TEXT    NOT NULL,
    dish_id          INTEGER REFERENCES dishes(id) ON DELETE SET NULL,
    match_status     TEXT    NOT NULL DEFAULT 'unmatched'
                     CHECK (match_status IN ('exact','suggested','confirmed','new_dish','unmatched')),
    match_score      REAL,                           -- bulanık eşleşme puanı (0-100)
    suggested_dish_id INTEGER REFERENCES dishes(id) ON DELETE SET NULL,
    parse_confidence REAL,                           -- OCR/ayrıştırma güveni (0-1)
    UNIQUE (menu_id, serve_date, meal, position)
);
CREATE INDEX IF NOT EXISTS idx_menu_items_date ON menu_items(serve_date);
CREATE INDEX IF NOT EXISTS idx_menu_items_status ON menu_items(match_status);

-- ---------------------------------------------------------------------
-- 7. Otomasyon, yönetim, geri bildirim, denetim
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sync_runs (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    trigger      TEXT NOT NULL CHECK (trigger IN ('schedule','manual','upload')),
    started_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    finished_at  TEXT,
    status       TEXT NOT NULL DEFAULT 'running'
                 CHECK (status IN ('running','success','unchanged','skipped','error')),
    step         TEXT,                               -- hata olduysa hangi adımda
    message      TEXT,
    menu_id      INTEGER REFERENCES menus(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS admin_users (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    username       TEXT NOT NULL UNIQUE,
    password_hash  TEXT NOT NULL,                    -- scrypt (services/auth.py), düz parola saklanmaz
    created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    last_login_at  TEXT
);

-- Anket: §17'deki sorular, 1-5 Likert. Yalnızca gerçek katılımcı yanıtları.
CREATE TABLE IF NOT EXISTS feedback_responses (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    submitted_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    lang               TEXT NOT NULL DEFAULT 'tr' CHECK (lang IN ('tr','en')),
    source             TEXT NOT NULL DEFAULT 'web' CHECK (source IN ('web','import')),
    q_ease_of_use      INTEGER CHECK (q_ease_of_use      BETWEEN 1 AND 5),
    q_find_daily_menu  INTEGER CHECK (q_find_daily_menu  BETWEEN 1 AND 5),
    q_dish_details     INTEGER CHECK (q_dish_details     BETWEEN 1 AND 5),
    q_nutrition_clarity INTEGER CHECK (q_nutrition_clarity BETWEEN 1 AND 5),
    q_diet_filters     INTEGER CHECK (q_diet_filters     BETWEEN 1 AND 5),
    q_photos           INTEGER CHECK (q_photos           BETWEEN 1 AND 5),
    q_allergen_clarity INTEGER CHECK (q_allergen_clarity BETWEEN 1 AND 5),
    q_speed            INTEGER CHECK (q_speed            BETWEEN 1 AND 5),
    q_overall          INTEGER CHECK (q_overall          BETWEEN 1 AND 5),
    comment            TEXT CHECK (comment IS NULL OR length(comment) <= 2000),
    consent            INTEGER NOT NULL CHECK (consent = 1)   -- onay olmadan kayıt yok
);

CREATE TABLE IF NOT EXISTS audit_log (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    actor      TEXT NOT NULL,                       -- 'system' veya admin kullanıcı adı
    action     TEXT NOT NULL,                       -- 'dish.update', 'menu.publish', ...
    entity     TEXT,
    entity_id  INTEGER,
    detail     TEXT                                 -- JSON
);
CREATE INDEX IF NOT EXISTS idx_audit_at ON audit_log(at);

-- ---------------------------------------------------------------------
-- 8. Türetilmiş görünüm: yemek düzeyinde alerjenler
--    (malzemelerden gelen + yönetici eklemeleri; 'contains' baskındır)
-- ---------------------------------------------------------------------
CREATE VIEW IF NOT EXISTS v_dish_allergens AS
SELECT dish_id, allergen_code,
       CASE WHEN SUM(level = 'contains') > 0 THEN 'contains' ELSE 'may_contain' END AS level
FROM (
    SELECT di.dish_id, ia.allergen_code, ia.level
      FROM dish_ingredients di
      JOIN ingredient_allergens ia ON ia.ingredient_id = di.ingredient_id
    UNION ALL
    SELECT dish_id, allergen_code, level FROM dish_allergen_overrides
)
GROUP BY dish_id, allergen_code;

-- Diyet etiketleri: malzemelerden türetilir. Malzemesi olmayan yemek hiçbir etiketi almaz.
CREATE VIEW IF NOT EXISTS v_dish_diet AS
SELECT d.id AS dish_id,
       COUNT(di.id) AS ingredient_count,
       CASE WHEN COUNT(di.id) > 0
             AND SUM(i.diet_class <> 'plant') = 0 THEN 1 ELSE 0 END AS is_vegan,
       CASE WHEN COUNT(di.id) > 0
             AND SUM(i.diet_class IN ('meat_fish','unknown')) = 0 THEN 1 ELSE 0 END AS is_vegetarian,
       -- 'no_gluten_ingredients': hiçbir malzeme gluten içermiyor/bilinmez değil
       CASE WHEN COUNT(di.id) > 0
             AND SUM(i.gluten <> 'none') = 0
             AND NOT EXISTS (SELECT 1 FROM dish_allergen_overrides o
                              WHERE o.dish_id = d.id AND o.allergen_code = 'gluten')
            THEN 1 ELSE 0 END AS no_gluten_ingredients,
       d.gluten_cross_contact_verified
  FROM dishes d
  LEFT JOIN dish_ingredients di ON di.dish_id = d.id
  LEFT JOIN ingredients i       ON i.id = di.ingredient_id
 GROUP BY d.id;
-- Arayüz kuralı: "Glutensiz" = no_gluten_ingredients = 1 AND gluten_cross_contact_verified = 1.
-- Yalnızca no_gluten_ingredients = 1 ise: "Gluten içeren malzeme yok (çapraz bulaşma doğrulanmadı)".
