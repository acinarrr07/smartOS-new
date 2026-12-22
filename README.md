# SmartOS

Antalya Bilim Üniversitesi yemekhane menüsünü dijitalleştiren akıllı yemek rehberi — Group Projects – Option 4.

Haftalık menü PDF'ini otomatik okur, yemekleri veri tabanıyla eşleştirir ve her yemek için fotoğraf, malzemeler,
tahmini tarif, porsiyon başı besin değerleri (enerji, protein, karbonhidrat, yağ, lif, tuz), 14 AB alerjeni ve
vegan / vejetaryen / glutensiz uygunluğunu Türkçe ve İngilizce sunar.

## Özellikler

- **Günlük ve haftalık menü**, tepsi besin özeti, birleşik filtreler (vegan, vejetaryen, gluten içermeyen, düşük kalori,
  yüksek protein, alerjensiz, alerjen hariç tutma) ve arama — mobil uyumlu, açık/koyu tema, TR/EN
- **Yemek detayı:** besin grafikleri, porsiyon başı gramajlarla malzemeler, 14 alerjen tablosu, tahmini tarif
- **Menü PDF'i okuma:** gün başlıklarını ve yemekleri PDF'teki sırayla çıkarır; aynı PDF'i iki kez işlemez
- **Akıllı eşleştirme:** “Domates Çorba” = “Domates Çorbası”; bilinmeyen yemekler “eksik veri” olarak açılır
- **Malzeme bazlı besin hesabı:** bilinmeyen değer uydurulmaz; kaynak (TürKomp / USDA FDC) her malzemede kayıtlı
- **Yönetici paneli:** yemek/malzeme/tarif/alerjen/fotoğraf düzenleme, canlı besin önizlemesi, eksik veri listesi,
  menü yükleme ve eşleştirme düzeltme, anket sonuçları, yedekleme, işlem kayıtları
- **OBS entegrasyonu:** istemci ve zamanlanmış senkron hazır; resmî erişim (token) verilince otomatik çalışır
- **Kullanıcı anketi:** 9 soru, 1–5 ölçek, anonim; özet ve CSV dışa aktarma

## Durum

| Aşama | Konu | Durum |
|---|---|---|
| 1 | Analiz, mimari, veri tabanı şeması | ✅ |
| 2 | Arayüz (HTML/CSS/JS) + anket sayfası | ✅ |
| 3 | Backend (FastAPI) + veri tabanı (SQLite) | ✅ |
| 4 | OBS entegrasyonu + PDF ayrıştırma | 🟡 PDF okuma çalışıyor (gerçek 23–27.11.2026 menüsü, 30/30 kalem). OBS API'si oturumsuz isteğe **HTTP 401** dönüyor; istemci hazır, **resmî token bekleniyor**. O zamana kadar PDF panelden yükleniyor. OCR yok |
| 5 | Yemek eşleştirme | ✅ |
| 6 | Besin değerleri ve alerjenler | ✅ Motor tamam · canlı sitede 21–25.12.2026 menüsünün 25 yemeği **tahmini** malzeme ve yaklaşık değerlerle girildi · 🟡 TürKomp ve yemekhane reçetesiyle doğrulanmadı |
| 7 | Fotoğraf sistemi | ✅ Sistem tamam · **fotoğraflar ekipte** |
| 8 | Yönetici paneli | ✅ |
| 9 | Test | ✅ Yazılım testleri (45 otomatik test, tarayıcı testleri, performans) · 🟡 **20 kişilik kullanıcı testi sonuçları girilmedi** |
| 10 | GitHub teslimi | 🟡 Depo yüklemeye hazır; yükleme ekip tarafından yapılacak |

## Hızlı başlangıç (Windows)

```powershell
python -m venv backend\.venv
```

```powershell
backend\.venv\Scripts\python -m pip install -r backend\requirements.txt
```

```powershell
backend\.venv\Scripts\python -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

`http://localhost:8000` adresini açın. İlk açılışta örnek veri yüklenir. Yönetici hesabı için:

```powershell
backend\.venv\Scripts\python backend\manage.py create-admin <kullanıcı-adı>
```

Panel: `http://localhost:8000/admin/` · API belgeleri: `http://localhost:8000/api/docs`

macOS / Linux'ta `backend\.venv\Scripts\python` yerine `backend/.venv/bin/python` kullanın.

## Belgeler

| Belge | İçerik |
|---|---|
| [docs/kurulum.md](docs/kurulum.md) | Kurulum, yönetim komutları, telefonlardan test, menü güncelleme, OBS ayarı |
| [docs/kullanim.md](docs/kullanim.md) | Kullanıcı ve yönetici kılavuzu |
| [docs/01-analiz-ve-mimari.md](docs/01-analiz-ve-mimari.md) | Gereksinim analizi, teknik mimari, veri modeli, OBS değerlendirmesi |
| [docs/test-raporu.md](docs/test-raporu.md) | Yazılım test sonuçları + kullanıcı testi şablonu |
| [docs/anket.md](docs/anket.md) | Kullanıcı anketi soruları |
| [docs/proje-raporu-taslak.md](docs/proje-raporu-taslak.md) | Proje raporu iskeleti |
| [docs/02-obs-erisim-talebi.md](docs/02-obs-erisim-talebi.md) | Bilgi İşlem'e OBS erişim talebi taslağı |
| [docs/surec-kayitlari/](docs/surec-kayitlari/) | Video belgeseli için süreç kayıtları |

## Proje yapısı

```
frontend/            HTML sayfaları, css/, js/ (pages/, admin/, data/menu-data.js = yayındaki haftalık menü, data/sample-data.js = örnek veri), assets/
backend/app/         FastAPI uygulaması
  api/               public.py (herkese açık), admin.py (yönetici)
  services/          nutrition, catalog, pdf_menu, matching, menu_import, obs_client, auth, admin_ops, feedback
  db/                schema.sql, seed (örnek veri), database.py
  jobs/sync.py       OBS senkronu
  cli.py             yönetim komutları (backend/manage.py)
backend/tests/       pytest testleri (gerçek menü PDF'i fixtures/ altında yalnızca yerelde; depoda yok)
docs/                belgeler
data/  backups/      çalışma verisi ve yedekler — git dışında
```

## Veri doğruluğu ilkeleri

- Tarifler **tahminidir**; yemekhanenin gerçek reçetesi değildir ve sitede bu açıkça yazar.
- Besin değerleri çiğ malzeme gramajlarından hesaplanan **tahminlerdir**. Bilinmeyen değer gösterilmez, uydurulmaz.
- Sunucuda örnek veriler ayrı işaretlidir ve gerçek menülere bağlanmaz. Canlı (statik) sitede menü adları ve günler gerçek
  listeden gelir; yemek içerikleri tahminidir ve sitede böyle yazar.
- “Glutensiz” yalnızca çapraz bulaşma kontrolü onaylandığında yazılır.
- Temsilî görseller ve AI ile iyileştirilmiş fotoğraflar sitede açıkça etiketlenir.

## Güvenlik

- OBS token'ı, oturum anahtarı ve parolalar yalnızca sunucuda (`.env`, `data/`) tutulur; git'e girmez.
- Yönetici parolaları scrypt ile saklanır; oturum çerezi imzalı, HttpOnly, SameSite=Strict; CSRF ve giriş denemesi koruması.
- Tüm girdiler sunucuda doğrulanır; güvenlik başlıkları (CSP vb.) gönderilir; yönetici işlemleri kayıt altına alınır.

## Testler

```powershell
backend\.venv\Scripts\python -m pip install -r backend\requirements-dev.txt
```

```powershell
backend\.venv\Scripts\python -m pytest backend\tests -q
```

GitHub'da her push'ta `.github/workflows/tests.yml` çalışır (Python 3.11 ve 3.13). Gerçek menü PDF'i personel adları
içerdiği için depoda yoktur; GitHub'da PDF okuma testleri atlanır, yerelde dosya varsa çalışır.
