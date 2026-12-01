# SmartOS — Aşama 1: Analiz ve Teknik Mimari

> Belge durumu: Aşama 1 çıktısı · Tarih: 30.11.2026
> Bu belge henüz çalışan kod içermez; mimariyi, veri modelini, OBS entegrasyon stratejisini ve geliştirme planını tanımlar.

---

## 1. Gereksinim analizi (özet)

| # | Gereksinim alanı | Karar / yorum | Aşama |
|---|---|---|---|
| R1 | Günlük + haftalık menü gösterimi | Menü verisi (`menus`, `menu_items`) yemek veri tabanından (`dishes`) ayrı tutulur | 2–3 |
| R2 | OBS'den otomatik menü alma | Ayrı modül (`obs_client`). Yetkilendirme yoksa **manuel PDF yükleme** aynı boru hattını kullanır | 4 |
| R3 | PDF okuma + OCR | `pdfplumber` (metin/tablo) → başarısızsa Tesseract `tur` OCR | 4 |
| R4 | Yemek eşleştirme | Normalizasyon + takma ad tablosu (kesin eşleşme otomatik) + bulanık eşleşme (yalnızca **öneri**, yönetici onayı) | 5 |
| R5 | Malzeme bazlı besin hesabı | Malzeme başına 100 g değerleri × gramaj ÷ porsiyon. Eksik malzeme verisi varsa sonuç "eksik" işaretlenir, uydurulmaz | 6 |
| R6 | Alerjen (14 AB alerjeni) + diyet etiketleri | Malzemelerden **türetilir**; yönetici yalnızca daha kısıtlayıcı yönde geçersiz kılabilir (ör. "eser miktar içerebilir") | 6 |
| R7 | Fotoğraf kütüphanesi | Kaynak türü zorunlu: `cafeteria` (gerçek) / `representative` (temsilî). Temsilî görselde arayüzde etiket | 7 |
| R8 | Yönetici paneli | Oturum tabanlı kimlik doğrulama, CRUD, eksik veri kuyruğu, eşleştirme onayı, OBS durumu, senkron logları | 8 |
| R9 | Otomasyon | Zamanlanmış senkron görevi; aynı menü `obs_menu_id` + dosya SHA-256 ile tekrar işlenmez | 4 |
| R10 | TR/EN | Arayüz metinleri JSON sözlük; yemek alanları veri tabanında `_tr` / `_en` sütunları | 2 |
| R11 | Filtreler + arama | İstemci tarafında birleşik filtre (vegan ∧ glutensiz ∧ düşük kalori ...) + API tarafında da aynı filtre | 2 |
| R12 | Geri bildirim / anket | Anket modülü; sonuçlar yalnızca gerçek yanıtlardan raporlanır | 2 (öne alındı, bkz. §8) |
| R13 | Güvenlik | Gizli bilgiler yalnızca `.env` (git dışı); parola hash (argon2); HttpOnly çerez; girdi doğrulama (Pydantic) | Tümü |

### Doğruluk kuralları (tüm aşamalarda geçerli)
- Bilinmeyen besin değeri = `NULL`, asla `0` değil. Arayüzde "veri yok" gösterilir.
- Her besin değerinin kaynağı (`TürKomp`, `USDA FDC`, `etiket`, `manuel-tahmin`) kaydedilir.
- Tarifler daima "Tahmini tarif — kurumun gerçek reçetesi değildir" uyarısıyla gösterilir.
- "Glutensiz" etiketi, yalnızca tüm malzemeler gluten içermiyor **ve** yönetici çapraz bulaşma kontrolünü onaylamışsa kesin ifadeyle verilir; aksi halde "Gluten içeren malzeme yok (çapraz bulaşma doğrulanmadı)" yazılır.
- Örnek veriler `is_sample = 1` ile işaretlenir; arayüzde "Örnek veri" rozeti çıkar.

---

## 2. Sistem mimarisi

```
┌──────────────────────────── Tarayıcı ────────────────────────────┐
│  frontend/  (HTML5 + CSS3 + Vanilla JS, ES modülleri)            │
│  index.html · week.html · dish.html · feedback.html · admin/     │
│        │  fetch() JSON  (yalnızca kendi backend'imize)           │
└────────┼─────────────────────────────────────────────────────────┘
         ▼
┌──────────────────────── backend/ (FastAPI) ──────────────────────┐
│  /api/public/*   menü, yemek, arama, anket gönderimi (okuma)     │
│  /api/admin/*    CRUD, onay kuyrukları, PDF yükleme, senkron     │
│  ─────────────── services ───────────────                        │
│  obs_client  →  pdf_parser  →  matcher  →  nutrition / allergens │
│  scheduler (APScheduler veya CLI: python -m app.jobs.sync)       │
│  ─────────────── storage ────────────────                        │
│  SQLite (data/smg.db) · data/menus/*.pdf · data/photos/*         │
└────────┼─────────────────────────────────────────────────────────┘
         ▼ (yalnızca yetki varsa, token .env'den)
   obsapi.antalya.edu.tr/api/cafeteria-menu/active
   obsapi.antalya.edu.tr/api/cafeteria-menu/{id}/download
```

**Neden bu yapı?**
- Frontend framework içermez; yalnızca statik dosyalardır. Geliştirmede FastAPI `StaticFiles` ile aynı adresten sunulur (CORS gerekmez); istenirse ayrı bir statik sunucuya taşınabilir.
- Hassas her şey (OBS token, yönetici parolası hash'i, oturum anahtarı) backend tarafındadır.
- SQLite → PostgreSQL geçişi için SQL standart tutulur; erişim tek bir `db` modülünden yapılır.

### Teknoloji listesi

| Katman | Seçim | Not |
|---|---|---|
| Frontend | HTML5, CSS3 (custom properties, grid), Vanilla JS (ES modules) | Grafikler: kendi SVG bileşenimiz (kütüphane gereksiz) |
| Backend | Python 3.11+, FastAPI, Uvicorn, Pydantic | |
| DB | SQLite 3 (WAL modu) | Yedek: `sqlite3 .backup` komutu + yönetici panelinden indirme |
| PDF | pdfplumber; OCR için pytesseract + Tesseract (`tur` dil paketi) | OCR opsiyonel bağımlılık |
| Eşleştirme | rapidfuzz | |
| Zamanlama | APScheduler (uygulama içi) | Alternatif: Windows Görev Zamanlayıcı / cron |
| Kimlik doğrulama | argon2-cffi + imzalı HttpOnly oturum çerezi + CSRF token | |
| Test | pytest + httpx TestClient | |

---

## 3. Klasör yapısı

```
smartos/
├── README.md
├── .gitignore
├── .env.example                 # gizli değer içermez, şablondur
├── docs/
│   ├── 01-analiz-ve-mimari.md   # bu belge
│   ├── 02-obs-erisim-talebi.md  # Bilgi İşlem'e gönderilecek talep taslağı
│   ├── kurulum.md               # (Aşama 10)
│   ├── kullanim.md              # (Aşama 10)
│   ├── test-raporu.md           # (Aşama 9 — yalnızca gerçek sonuçlar)
│   └── surec-kayitlari/         # video belgeseli için tarihli notlar/ekran görüntüleri
├── frontend/
│   ├── index.html               # ana sayfa + günün menüsü
│   ├── week.html                # haftalık menü (Pzt–Cum sekmeleri)
│   ├── dish.html                # yemek detayı (?id=)
│   ├── feedback.html            # kullanıcı anketi
│   ├── admin/
│   │   ├── login.html
│   │   └── index.html           # panel (sekmeler: Yemekler, Eksikler, Eşleştirme, Menüler, OBS, Loglar)
│   ├── css/                     # tokens.css, base.css, components.css (+ admin.css Aşama 8)
│   ├── js/                      # api.js, i18n.js (TR/EN metinleri), nutrition.js, ui.js,
│   │                            # data/sample-data.js, pages/*.js (+ admin/*.js Aşama 8)
│   └── assets/                  # logo, ikonlar, placeholder görseller
├── backend/
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py              # FastAPI uygulaması, router kayıtları, static mount
│   │   ├── config.py            # .env okuma
│   │   ├── db/
│   │   │   ├── schema.sql       # ✅ Aşama 1'de tasarlandı
│   │   │   ├── database.py
│   │   │   └── seed/            # sample_dishes.json, allergens, ingredients (kaynaklı)
│   │   ├── api/                 # public.py, admin.py, auth.py
│   │   ├── services/            # obs_client.py, pdf_parser.py, matcher.py,
│   │   │                        # nutrition.py, allergens.py, photos.py, sync.py
│   │   └── jobs/                # sync.py (CLI giriş noktası)
│   └── tests/
└── data/                        # git'e GİRMEZ
    ├── smg.db
    ├── menus/                   # indirilen / yüklenen PDF'ler
    └── photos/                  # yemek fotoğrafları (orijinal + web boyutu)
```

---

## 4. Veri tabanı tasarımı

Tam şema: [`backend/app/db/schema.sql`](../backend/app/db/schema.sql)

```
menus 1──* menu_items *──0..1 dishes 1──* dish_ingredients *──1 ingredients 1──0..1 ingredient_nutrients
                                   │                                  └──* ingredient_allergens *──1 allergens
                                   ├──* dish_aliases        (eşleştirme için takma adlar)
                                   ├──* recipe_steps
                                   ├──* dish_photos
                                   ├──* dish_allergen_overrides
                                   └──1 dish_nutrition      (hesaplanmış önbellek)
sync_runs · admin_users · feedback_responses · audit_log
```

**Temel tasarım kararları**
1. **Menü ≠ Yemek.** `menu_items.raw_text` PDF'te yazanı aynen saklar; `dish_id` eşleşince dolar. Yanlış eşleşme düzeltilebilir, ham veri kaybolmaz.
2. **Besin değerleri malzemeden türetilir.** `dish_nutrition` bir önbellektir; malzeme veya gramaj değişince yeniden hesaplanır. `missing_count > 0` ise değerler "eksik" gösterilir.
3. **Diyet sınıfı malzeme düzeyinde.** `ingredients.diet_class` ∈ {`plant`, `dairy_egg_honey`, `meat_fish`, `unknown`}. Vegan = tüm malzemeler `plant`; vejetaryen = hiçbiri `meat_fish` ve hiçbiri `unknown`.
4. **Alerjenler iki seviyeli:** `contains` / `may_contain`. Yönetici geçersiz kılması yalnızca ekleme yapabilir; malzemeden gelen alerjen kaldırılamaz (güvenlik).
5. **Yemek durumu:** `incomplete` (otomatik oluşturuldu) → `review` → `approved`. Kullanıcıya `incomplete` yemek adıyla ve "Bilgiler hazırlanıyor" notuyla gösterilir.
6. **Tekrar işleme engeli:** `menus.obs_menu_id UNIQUE` ve `menus.file_sha256 UNIQUE`.

---

## 5. OBS entegrasyonu — teknik durum değerlendirmesi

### Doğrulanan gözlemler (30.11.2026)
- `GET https://obsapi.antalya.edu.tr/api/cafeteria-menu/active` → oturumsuz istekte **HTTP 401**. Yanıt başlıkları: `Server: nginx`, `X-Powered-By: PHP/8.4`, gövdesi Laravel tarzı "Unauthorized" sayfası. `WWW-Authenticate` başlığı yok.
- Muhtemel yorum (doğrulanmadı): Laravel tabanlı bir API; OBS ön yüzü büyük olasılıkla `Authorization: Bearer <token>` (Sanctum/Passport benzeri) ile istek atıyor. Kesin yöntem ancak Bilgi İşlem'den öğrenilebilir.

### Değerlendirilen seçenekler

| Seçenek | Açıklama | Durum / karar |
|---|---|---|
| **A. Resmî erişim** | Bilgi İşlem'den salt okunur servis hesabı / API anahtarı ya da herkese açık menü endpoint'i istenir | **Önerilen.** Talep taslağı: `docs/02-obs-erisim-talebi.md`. Onay gelirse `.env` içine `OBS_API_TOKEN` girilir; kod değişmez |
| **B. Manuel PDF yükleme** | Yetkili bir kişi menü PDF'ini OBS'den kendi oturumuyla indirir, yönetici paneline yükler | **Bugün çalışır.** A ile *aynı* ayrıştırma/eşleştirme boru hattını kullanır. Varsayılan yedek yol |
| C. Kişisel oturum token'ı | Yöneticinin kendi OBS token'ını geçici olarak `.env`'e koyması | Yalnızca Bilgi İşlem/kullanım koşulları izin verirse. Token süresi dolar; kodda sabitlenmez, git'e girmez |
| ✗ Parola ile otomatik giriş / kimlik doğrulama atlatma | — | **Yapılmayacak.** Kullanıcı parolası saklanmaz, oturum kazıma yapılmaz |

### Modül tasarımı (`services/obs_client.py`)
```
OBSClient(base_url, token|None)
  .fetch_active() -> ActiveMenu | raises OBSUnauthorized / OBSUnavailable
  .download(menu_id) -> bytes (PDF)
sync.run():
  1. token yoksa → sync_runs'a "skipped: no_credentials" yaz, çık (uygulama çalışmaya devam eder)
  2. fetch_active → obs_menu_id zaten varsa ve updated_at aynıysa → "unchanged"
  3. tarih kontrolü: week_end_date < bugün ise "güncel" olarak yayımlama
  4. download → SHA-256 → data/menus/{id}_{sha8}.pdf
  5. pdf_parser → gün/yemek listesi → menu_items
  6. matcher → dish_id / öneri / yeni 'incomplete' yemek
  7. ayrıştırma güveni düşükse menü 'needs_review', değilse 'published'
  8. her adım sync_runs + audit_log'a yazılır; hata yönetici panelinde görünür
```
OBS'ye ulaşılamazsa veri tabanındaki en son yayımlanmış menü gösterilmeye devam eder.

### PDF ayrıştırma riski
Gerçek bir menü PDF'i görmeden ayrıştırıcı kesinleştirilemez. Menü PDF'leri genelde günlerin sütun olduğu tablolardır; `pdfplumber.extract_tables()` ile başlanır, gün başlıkları (`PAZARTESİ`, `23.11.2026` vb.) regex ile tespit edilir. **Gerekli girdi:** en az 2 gerçek haftalık menü PDF'i (ör. 150 numaralı menü).

---

## 6. Besin verisi stratejisi

- **Birincil kaynak: TürKomp** (turkomp.tarimorman.gov.tr). Herkese açık bir API'si bulunmadığından değerler malzeme bazında elle girilir ve `source='TurKomp'`, `source_ref=<gıda kodu>` olarak kaydedilir. Kullanım koşulları teslimden önce kontrol edilmeli.
- **İkincil kaynak: USDA FoodData Central** (kamu malı) — TürKomp'ta olmayan malzemeler için, `source='USDA_FDC'` ile.
- **Tuz:** kaynak sodyum veriyorsa `tuz = sodyum × 2,5`; dönüşüm `nutrition_note`'a yazılır.
- **Sınırlama (arayüzde belirtilir):** Pişirme kayıpları ve yağ emilimi hesaba katılmaz; değerler çiğ malzeme toplamına dayalı *tahmindir*.

---

## 7. Sayfa yapısı ve kullanıcı akışı

| Sayfa | İçerik |
|---|---|
| `index.html` | Logo, tarih, üniversite adı, günün menüsü kartları, günlük besin özeti (seçilen yemeklerin toplamı), öne çıkanlar, filtre çubuğu, arama, haftalık menüye geçiş, TR/EN |
| `week.html` | Pzt–Cum sekmeleri (klavye ve kaydırma ile geçiş), aynı kart bileşeni ve filtreler |
| `dish.html?id=` | Büyük fotoğraf (temsilî ise rozet), açıklama, malzemeler + gramaj, tahmini tarif, porsiyon/süreler, besin halkaları ve çubuklar, alerjenler, diyet etiketleri, veri kaynakları |
| `feedback.html` | §17'deki 9 soru (1–5 ölçek) + yorum + onay kutusu |
| `admin/login.html`, `admin/index.html` | Panel sekmeleri: Genel bakış, Yemekler, Eksik veriler, Eşleştirme kuyruğu, Menüler (PDF yükle), Malzemeler, OBS durumu & loglar, Anket sonuçları, Yedekleme |

Tasarım dili: sıcak krem zemin, koyu zeytin/kömür tipografi, terracotta vurgu; başlıklarda serif (ör. Fraunces), gövdede okunaklı sans (ör. Inter); büyük fotoğraf odaklı kartlar; karanlık mod.

---

## 8. Geliştirme planı ve takvim gerçeği

**Bugün 30.11.2026.** Proje takvimine göre geliştirme (≤22.11) ve 20 kişilik kullanıcı testi (23–29.11) dönemleri geçmiş; **01.12.2026 katılımcı geri bildirim teslimi yarın.** Gerçekleşen durum ekip tarafından teyit edilmeli. Bu nedenle önerilen sıra:

| Sıra | Aşama | Çıktı | Tahmini |
|---|---|---|---|
| 1 | ✅ Aşama 1 — Analiz | Bu belge, şema, iskelet | tamam |
| 2 | ✅ Aşama 2 — Arayüz (+ anket sayfası öne alındı) | Tüm sayfalar örnek veriyle çalışır | tamam |
| 3 | ✅ Aşama 3 — Backend + DB | FastAPI, SQLite, public API, seed, anket kaydı, CLI | tamam |
| 4 | Aşama 6 — Besin & alerjen motoru | Malzeme bazlı hesap, diyet türetme, testler | 1 oturum |
| 5 | ✅ Aşama 8 — Yönetici paneli | Giriş, CRUD, eksik veri, PDF yükleme, eşleştirme düzeltme, fotoğraf, anket, yedek | tamam |
| 6 | 🟡 Aşama 4 — PDF ayrıştırma + OBS modülü | PDF ayrıştırma ve `import-menu` tamam (gerçek 23–27.11 menüsüyle test edildi); OBS istemcisi + zamanlayıcı hazır, token bekliyor | kısmen tamam |
| 7 | Aşama 5 — Eşleştirme | Takma ad + bulanık öneri + onay kuyruğu | 1 oturum |
| 8 | Aşama 7 — Fotoğraflar | Yükleme, yeniden boyutlandırma, kaynak etiketi | ekibin fotoğraflarına bağlı |
| 9–10 | Test + GitHub teslimi | pytest, manuel test listesi, README, kurulum/kullanım kılavuzu | 1 oturum |

Aşama 4'ün sırası değişti: OBS erişimi dış onaya bağlı olduğu için, önce kendi kontrolümüzdeki parçalar bitirilir.

---

## 9. Ekipten gereken girdiler

1. **Python 3.11+ kurulumu** (bu bilgisayarda Python ve Git bulunamadı). Aşama 2 yalnızca tarayıcı gerektirir; Aşama 3'ten itibaren Python gerekir.
2. **Gerçek menü PDF'leri** (en az 2 hafta) — ayrıştırıcıyı doğru kurmak için.
3. **OBS erişim durumu** — Bilgi İşlem'e başvuru yapıldı mı / yapılacak mı?
4. **Yemek fotoğrafları** — dosya adlandırma önerisi: `YYYY-MM-DD_yemek-adi_01.jpg`.
5. **Kullanıcı testinin gerçek durumu** — 20 kişilik test yapıldıysa yanıtların hangi formatta olduğu (Google Forms CSV vb.); içe aktarma desteği eklenebilir.
