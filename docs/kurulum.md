# Kurulum ve Çalıştırma Kılavuzu

Windows (PowerShell) için yazılmıştır. Komutların hepsi **proje kök klasöründen** çalıştırılır.

## 1. Gereksinimler

- Python 3.11 veya üzeri (3.15 ile test edildi)
- İnternet bağlantısı (ilk kurulumda paket indirmek için; arayüz yazı tiplerini Google Fonts'tan yükler)

> **Windows uzun yol sınırı:** Proje klasörünün yolu çok uzunsa (≈120 karakterden uzun) paket kurulumu
> `WinError 206` hatası verebilir. Projeyi `C:\Projeler\smartos` gibi kısa bir yola koyun.

## 2. Kurulum (bir kez)

```powershell
python -m venv backend\.venv
```

```powershell
backend\.venv\Scripts\python -m pip install -r backend\requirements.txt
```

```powershell
Copy-Item .env.example .env
```

`.env` dosyası git'e eklenmez. Şimdilik değiştirmeniz gereken bir değer yoktur.

## 3. Uygulamayı başlatma

```powershell
backend\.venv\Scripts\python -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

Tarayıcıda `http://localhost:8000` adresini açın. API belgeleri: `http://localhost:8000/api/docs`

İlk açılışta `data/smg.db` veri tabanı oluşturulur ve **örnek veri** yüklenir (18 yemek, 1 haftalık örnek menü).
Örnek menü, sunucu her başladığında içinde bulunulan haftaya kaydırılır. Gerçek menülere bu işlem uygulanmaz.

### Aynı ağdaki telefonlardan test (kullanıcı testi için)

```powershell
backend\.venv\Scripts\python -m uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port 8000
```

Sonra telefondan `http://<bilgisayarın-IP-adresi>:8000` açılır (IP: `ipconfig` → IPv4 Address).
Windows Güvenlik Duvarı ilk seferde izin isteyebilir; yalnızca **özel ağ** için izin verin.
Bu mod yalnızca güvendiğiniz ağda ve test süresince kullanılmalıdır.

### Yönetici hesabı ve panel

```powershell
backend\.venv\Scripts\python backend\manage.py create-admin ayse
```

Parola gizli olarak iki kez sorulur (en az 10 karakter; harf ve rakam/sembol içermeli). Ardından
`http://localhost:8000/admin/` adresinden giriş yapın. Oturum 8 saat geçerlidir; parola değişince açık oturumlar kapanır.
15 dakikada 5 hatalı denemeden sonra giriş geçici olarak engellenir. Parolayı değiştirmek için aynı komutu `--reset` ile çalıştırın.

Panelde yapılan her değişiklik **Sistem ve OBS → İşlem kayıtları** bölümünde kim/ne zaman bilgisiyle tutulur.

Önerilen iş akışı (her hafta):
1. **Menüler** → OBS'den indirdiğiniz PDF'i yükleyin → eşleştirmeleri kontrol edin.
2. **Eksik veriler** → her yeni yemek için malzeme + gramaj, tarif, İngilizce ad girin; örnek veride benzeri varsa “Örnek veriden doldur” ile başlayıp düzeltin.
3. Malzemelerin TürKomp değerlerini **Malzemeler** ekranından girin (kaynak ve gıda kodu ile).
4. Fotoğrafı yükleyin, durumu **Onaylı** yapın.

## 4. Testleri çalıştırma

Test paketleri bir kez kurulur:

```powershell
backend\.venv\Scripts\python -m pip install -r backend\requirements-dev.txt
```

```powershell
backend\.venv\Scripts\python -m pytest backend\tests -q
```

GitHub'a yüklendiğinde aynı testler `.github/workflows/tests.yml` ile her push'ta Python 3.11 ve 3.13 üzerinde otomatik çalışır.

Gerçek menü PDF'i (`backend/tests/fixtures/menu-2026-11-23.pdf`) personel adları içerdiği için depoya konmaz.
Bu dosya yoksa PDF okuma ve menü yükleme testleri atlanır (32 test çalışır, 2 grup atlanır). Bu testleri yerelde
çalıştırmak için OBS'den indirdiğiniz bir menü PDF'ini bu adla oraya koyun. Farklı bir haftanın PDF'i kullanılırsa
testlerdeki beklenen yemek listesi güncellenmelidir.

## 5. Yönetim komutları

| Komut | Ne yapar |
|---|---|
| `backend\.venv\Scripts\python backend\manage.py feedback-summary` | Anket özeti: soru başına yanıt sayısı, ortalama, medyan, 1–5 dağılımı |
| `backend\.venv\Scripts\python backend\manage.py export-feedback anket.csv` | Tüm anket yanıtlarını CSV'ye aktarır (Excel uyumlu) |
| `backend\.venv\Scripts\python backend\manage.py import-feedback dosya.csv` | Çevrimdışı önizleme modunda indirilen CSV'yi veri tabanına ekler; aynı yanıtı iki kez eklemez |
| `backend\.venv\Scripts\python backend\manage.py import-menu menu.pdf` | OBS'den indirilen haftalık menü PDF'ini okur, günlere ayırır, yemekleri eşleştirir; bilinmeyen yemekleri "eksik veri" olarak oluşturur. Aynı PDF iki kez işlenmez |
| `backend\.venv\Scripts\python backend\manage.py list-menus` | Menüleri ve son OBS senkronlarını listeler |
| `backend\.venv\Scripts\python backend\manage.py sync-obs` | OBS'den güncel menüyü hemen kontrol eder (token gerekir) |
| `backend\.venv\Scripts\python backend\manage.py backup` | Veri tabanını `backups/` klasörüne yedekler |
| `backend\.venv\Scripts\python backend\manage.py seed-sample` | Örnek veriyi yeniden yükler |
| `backend\.venv\Scripts\python backend\manage.py remove-sample` | Örnek verileri siler (gerçek kayıtlara dokunmaz) |
| `backend\.venv\Scripts\python backend\manage.py init-db` | Şemayı uygular |

## 6. Haftalık menüyü güncelleme

**Şimdilik (OBS erişimi yokken):** OBS'ye kendi hesabınızla girip haftalık menü PDF'ini indirin, sonra:

```powershell
backend\.venv\Scripts\python backend\manage.py import-menu "C:\Users\<kullanıcı>\Downloads\menu.pdf"
```

Gerçek bir menü yüklendiği andan itibaren örnek menü sitede gösterilmez. Bu haftaya ait menü yoksa
en son menü "eski menü" uyarısıyla gösterilir.

**OBS erişimi verildiğinde:** `.env` dosyasında şu satırları doldurun ve sunucuyu yeniden başlatın.
Sunucu menüyü `OBS_SYNC_INTERVAL_MINUTES` dakikada bir (varsayılan 6 saat) kendisi kontrol eder.

```
OBS_ENABLED=true
OBS_API_TOKEN=<Bilgi İşlem'in verdiği salt okunur token>
```

Token dosyada kalır, git'e girmez, log'lara ve API yanıtlarına yazılmaz. Kişisel OBS parolanızı buraya yazmayın.

## 7. Sunucusuz önizleme

`frontend/index.html` dosyasına çift tıklanırsa veya site GitHub Pages'ten açılırsa uygulama sunucusuz çalışır:
haftalık menü `frontend/js/data/menu-data.js`, ortak yemekler `frontend/js/data/sample-data.js` dosyasından gelir.

**Canlı sitede haftayı değiştirmek için** yalnızca `menu-data.js` düzenlenir: `weekStart`, `weekEnd` ve `days` yeni PDF'e
göre yazılır, tanımsız yemekler `dishes` listesine eklenir. Hafta bitince site kendiliğinden "eski menü" uyarısı gösterir.

## 8. Dosya konumları

| Yol | İçerik | Git |
|---|---|---|
| `data/smg.db` | Veri tabanı | hariç |
| `data/menus/` | İçe aktarılan menü PDF'leri (`<hafta-başı>_<sha>.pdf`) | hariç |
| `backend/tests/fixtures/menu-2026-11-23.pdf` | Ayrıştırıcı testleri için gerçek menü örneği (personel adları içerir) | hariç — ekip kararıyla depoya konmuyor; dosya yoksa ilgili testler atlanır |
| `data/logs/app.log` | Uygulama ve hata kayıtları (döner dosya, 5×1 MB) | hariç |
| `data/photos/` | Yemek fotoğrafları (Aşama 7) | hariç |
| `backups/` | Veri tabanı yedekleri | hariç |
| `data/.session_secret` | Oturum imzalama anahtarı (yoksa otomatik üretilir; `SMG_SESSION_SECRET` ile de verilebilir) | hariç |
| `.env` | Gizli ayarlar | hariç |
