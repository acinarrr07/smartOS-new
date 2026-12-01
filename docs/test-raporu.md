# Test Raporu

> Son güncelleme: 30.11.2026
> Bu rapor iki bölümden oluşur. **Bölüm A**, geliştirme sırasında yapılmış ve sonuçları gerçek olan yazılım testleridir.
> **Bölüm B**, 20 kişilik kullanıcı testinin şablonudur ve **henüz doldurulmamıştır**: anket yanıtları toplanmadan
> hiçbir sonuç yazılmamalıdır.

---

## Bölüm A — Yazılım testleri (tamamlandı)

### A1. Test ortamı

| Öğe | Değer |
|---|---|
| İşletim sistemi | Windows 11 |
| Python | 3.15.2 |
| Paketler | fastapi 0.165.0 · starlette 1.10.0 · pydantic 2.14.4 · uvicorn 0.55.0 · pdfplumber 0.11.11 |
| SQLite | 3.53.4 |
| Tarayıcı | Chromium tabanlı (Claude masaüstü uygulamasının tarayıcı paneli) |
| Gerçek veri | OBS'den indirilmiş 23–27.11.2026 haftalık menü PDF'i |

Python 3.11 ve 3.13 için GitHub Actions iş akışı hazırdır (`.github/workflows/tests.yml`), ancak depo henüz
GitHub'a yüklenmediği için **o sürümlerde çalıştırılmamıştır**.

Gerçek menü PDF'i personel adları içerdiği için ekip kararıyla depoya konmadı. Bu nedenle GitHub'da PDF okuma ve menü
yükleme testleri atlanır (32 geçer, 2 grup atlanır). Aşağıdaki 45/45 sonucu, PDF'in bulunduğu yerel ortamda alınmıştır.

### A2. Otomatik testler — 45/45 başarılı

Çalıştırma: `python -m pytest backend/tests -v` → **45 passed** (3,8 sn).

| Dosya | Test | Neyi doğrular |
|---|---|---|
| `test_nutrition.py` | 7 | Porsiyon başı hesap (Σ gramaj × değer / porsiyon); bilinmeyen değerin 0 değil boş kalması; vegan/vejetaryen kuralları; malzemesiz yemeğin etiket almaması; “glutensiz” için çapraz bulaşma onayı şartı; “içerir”in “içerebilir”e baskın olması; Türkçe karakter normalizasyonu |
| `test_api.py` | 14 | Güvenlik başlıkları (CSP, nosniff); arayüzün sunulması; durum ucunun token sızdırmaması; menü yapısı; **mercimek çorbası için elle hesaplanan 218,7 kcal ve 1,54 g tuz ile birebir eşleşme**; eksik verili yemek; 404/422 durumları; birleşik filtreler; anket doğrulama (onay zorunlu, 1–5 dışı ret, eksik/fazla alan ret); IP başına gönderim sınırı; eski menü işareti; örnek menünün yalnızca kendisinin kaydırılması; CSV dışa/içe aktarma ve tekrar eklememe; yedekleme |
| `test_menu_import.py` | 12 | **Gerçek PDF'in 5 gün × 6 kalem olarak doğru okunması**; tablo bulunamazsa kelime konumu yönteminin aynı sonucu vermesi (imza satırını katmadan); PDF olmayan dosyanın reddi; tarih aralığı denetimi; “Çorba/Çorbası” ek eşleştirmesi; kategori tahmini; içe aktarma (30 kalem, 25 yeni yemek); aynı PDF'in ikinci kez işlenmemesi; örnek verinin gerçek menüye bağlanmaması; gerçek menünün örnek menüye üstünlüğü; OBS senkronu: token yokken atlama, tek seferlik içe aktarma, değişiklik yokken tekrar indirmeme, hata durumunda yarım kayıt bırakmama ve token'ı mesajlara yazmama |
| `test_admin.py` | 12 | scrypt parola karması ve parola kuralları; imzalı oturumun kurcalanınca/süresi dolunca reddi; oturumsuz erişimin reddi; 5 hatalı girişten sonra engelleme ve kayıt; HttpOnly + SameSite=Strict çerez; başka siteden gelen isteklerin reddi (CSRF); parola değişince oturumun düşmesi; yemek yaşam döngüsü ve onay kuralları (İngilizce ad, malzeme, tarif, besin verisi şartı); malzeme değişince yeniden hesaplama; kullanılan malzemenin silinememesi; hatalı girdilerin reddi; fotoğraf kuralları (yalnız JPEG/PNG/WebP, AI açıklaması zorunlu, yemekhane fotoğrafının temsilî görselin önüne geçmesi); menü yükleme, yeniden bağlama, birleştirme, örnek veriden doldurma, yayından kaldırma, menüde kullanılan yemeğin arşivlenmesi; anket özeti, CSV ve yedek indirme |

Ek doğrulamalar:
- **Python ↔ JavaScript hesap paritesi:** 18 örnek yemeğin tamamında sunucu (Python) ve tarayıcı (JS) hesapları
  enerji, makrolar, tuz, diyet etiketleri ve alerjenlerde **birebir aynı** çıktı (fark: 0).
- **Veri tabanı şeması:** 17 tablo + 2 görünüm SQLite'ta kuruldu; 10 hatalı girişin (ör. negatif gramaj, onaysız anket,
  aynı PDF'in iki kez kaydı) tamamı kısıtlarla reddedildi.

### A3. Tarayıcıda elle yapılan testler

| Alan | Senaryo | Sonuç |
|---|---|---|
| Ana sayfa | Günün menüsü, tepsi özeti ekle/çıkar, filtreler (tek ve birlikte), alerjen hariç tutma, arama (TR ve EN adla) | Başarılı |
| Haftalık menü | Gün sekmeleri, ← → tuşları, `#tarih` bağlantısı, eksik verili gün toplamı | Başarılı |
| Yemek detayı | Besin grafikleri, 14 alerjen tablosu, tahmini tarif uyarısı, eksik veri bildirimi, olmayan yemek | Başarılı |
| Anket | Boş gönderim uyarısı, onaysız gönderim engeli, sunucuya kayıt, çevrimdışı modda tarayıcıya kayıt ve CSV | Başarılı |
| Dil / tema | Türkçe ↔ İngilizce, açık ↔ koyu tema | Başarılı |
| Mobil (375 px) | Yatay taşma yok; alt menü; alerjen paneli alt sayfa olarak açılıyor | Başarılı (2 hata bulundu, düzeltildi) |
| Çevrimdışı | Sunucu yokken örnek veriyle çalışma ve durum bildirimi | Başarılı |
| Gerçek menü | 23–27.11 PDF'i içe aktarıldıktan sonra sitede “eski menü” uyarısıyla gösterim; veri uydurulmaması | Başarılı |
| Yönetici paneli | Giriş/yanlış parola, eksik veri listesi, örnek veriden doldurma + canlı önizleme + onay, fotoğraf yükleme, malzeme oluştur/sil, menü eşleştirme ekranı, anket ve sistem ekranları | Başarılı |

Panel testleri gerçek veri tabanında yapıldı; test öncesi yedek alındı ve test sonrası geri yüklendi, test hesabı silindi.

### A4. Performans (yerel sunucu, ısınma sonrası 50 istek)

| İstek | Medyan | p95 | Boyut |
|---|---|---|---|
| `/` (ana sayfa HTML) | 2,5 ms | 2,8 ms | 1,2 KB |
| `/api/public/menu/current` | 4,6 ms | 4,9 ms | 23,6 KB |
| `/api/public/dishes` (43 yemek) | 5,7 ms | 6,2 ms | 53,0 KB |
| `/api/public/dishes/mercimek-corbasi` | 3,7 ms | 4,2 ms | 2,5 KB |
| `/js/ui.js` | 2,2 ms | 2,7 ms | 22,9 KB |

Ölçüm aynı bilgisayardaki sunucuya yapılmıştır; ağ gecikmesi ve yazı tiplerinin Google Fonts'tan yüklenmesi dahil değildir.

### A5. Test sırasında bulunan ve düzeltilen hatalar

| # | Hata | Düzeltme |
|---|---|---|
| 1 | Filtre çipleri yatay kaydırma kabında olduğu için alerjen paneli kırpılıyordu | Çipler satır kaydırmalı yapıldı |
| 2 | İngilizcede yüzde işareti başta yazılıyordu (%34) | Dile göre biçimlendirme (TR %34, EN 34%) |
| 3 | Mobilde alerjen paneli ekran dışında açılıyordu (CSS öncelik sırası) | Seçici önceliği düzeltildi, alt sayfa olarak açılıyor |
| 4 | Mobilde gün sekmeleri filtrelerin altında kalıyordu | Sekmeler filtrelerin üstüne alındı |
| 5 | Besin verisi olmayan menüde tepsi “0 kcal”, gün özeti “en az 0 kcal” gösteriyordu (yanıltıcı) | “Besin değerleri henüz girilmedi” bildirimi |
| 6 | Besin verisi yokken “Öne çıkanlar” başlığı boş görünüyordu | Bölüm gizlendi |
| 7 | Örnek yemeklerin takma adları aynı adlı gerçek yemeğin kaydını engelliyordu (“Bulgur Pilavı”) | Örnek yemeklere takma ad yazılmıyor; eski veri tabanı açılışta düzeltiliyor |
| 8 | Oturum belirteci `now=0` verildiğinde süreyi yanlış hesaplıyordu | Açık `None` denetimi |
| 9 | AI ile iyileştirilmiş fotoğraf sitede belirtilmiyordu | Fotoğraf etiketine “AI ile iyileştirildi” eklendi |

### A6. Bilinen sınırlamalar

- **OBS otomatik senkronu canlı ortamda test edilemedi:** API yetkilendirme istiyor (HTTP 401); yalnızca sahte sunucu ile test edildi.
- **OCR yok:** Taranmış (metinsiz) PDF gelirse sistem açık bir hata verir; elle giriş gerekir.
- **Besin değerleri:** 25 gerçek yemeğin malzeme ve TürKomp verileri henüz girilmedi; örnek veriler doğrulanmamıştır.
- **Fotoğraflar** yeniden boyutlandırılmıyor; büyük dosyalar mobilde yavaş yüklenebilir.
- **Yönetici paneli** yalnızca Türkçe.
- Ekran okuyucu ile ayrıntılı erişilebilirlik testi yapılmadı (klavye ile gezinme ve odak görünürlüğü kontrol edildi).

---

## Bölüm B — Kullanıcı testi (20 katılımcı) — DOLDURULMADI

> Bu bölüm yalnızca gerçek katılımcı yanıtlarıyla doldurulmalıdır. Örnek veya tahmini sonuç yazmayın.

### B1. Yöntem (ekip dolduracak)

- Test tarihleri: …
- Katılımcı sayısı: … (hedef: en az 20)
- Katılımcı profili: … (öğrenci / personel, diyet tercihi olanlar vb.)
- Uygulama sürümü ve veri durumu: … (örnek veri mi, gerçek menü mü)
- Görevler: 1) Bugünün menüsünü bul 2) Vegan bir yemek bul 3) Bir yemeğin alerjenlerini öğren 4) Haftalık menüde Cuma'ya geç 5) Anketi doldur

### B2. Sonuçlar

Sonuçları üretmek için:

```powershell
backend\.venv\Scripts\python backend\manage.py feedback-summary
```

veya yönetici paneli → **Anket sonuçları** → **CSV indir**.

| Soru | n | Ortalama | Medyan | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|---|---|
| Uygulamayı kullanmak kolaydı | | | | | | | | |
| Günün menüsünü kolayca bulabildim | | | | | | | | |
| Yemek detayları anlaşılırdı | | | | | | | | |
| Besin değerleri yeterince açıktı | | | | | | | | |
| Diyet filtreleri kullanışlıydı | | | | | | | | |
| Fotoğraflar yeterliydi | | | | | | | | |
| Alerjen bilgileri anlaşılırdı | | | | | | | | |
| Uygulama hızlı çalıştı | | | | | | | | |
| Genel olarak memnun kaldım | | | | | | | | |

### B3. Öne çıkan yorumlar ve yapılan iyileştirmeler (ekip dolduracak)

| Geri bildirim | Kaç kişi | Yapılan değişiklik |
|---|---|---|
| | | |
