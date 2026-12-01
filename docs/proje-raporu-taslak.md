# SmartOS — Proje Raporu (Taslak)

> Bu bir iskelettir. **[EKİP]** ile işaretli bölümleri yalnızca ekip, kendi gerçek verileriyle doldurmalıdır.
> Yazılımla ilgili bölümler mevcut kod ve testlere dayanır.

## 1. Giriş
- Problem: Yemekhanede sunulan yemeklerin içeriği, besin değeri ve alerjenleri kullanıcılar için görünür değil.
- Amaç: OBS'de yayımlanan haftalık menüyü dijitalleştirip her yemeğin malzeme, tahmini tarif, besin değeri,
  alerjen ve diyet uygunluğu bilgisini sunmak.
- Kapsam: Antalya Bilim Üniversitesi personel–öğrenci yemekhanesi, Group Projects – Option 4.
- **[EKİP]** Ekip üyeleri ve görev dağılımı.

## 2. Gereksinim analizi
Ayrıntı: [01-analiz-ve-mimari.md](01-analiz-ve-mimari.md) §1.

## 3. Sistem tasarımı
- Mimari: Vanilla HTML/CSS/JS arayüz + Python FastAPI + SQLite ([01-analiz-ve-mimari.md](01-analiz-ve-mimari.md) §2).
- Veri modeli: 17 tablo, menü verisi ile yemek veri tabanı ayrı ([schema.sql](../backend/app/db/schema.sql)).
- Besin hesabı: porsiyon başı değer = Σ(malzeme gramajı × 100 g değeri ÷ 100) ÷ porsiyon sayısı; bilinmeyen değer
  uydurulmaz. Referans alım: AB 1169/2011 Ek XIII.
- Alerjenler: AB 1169/2011 Ek II'deki 14 alerjen; malzemelerden türetilir, yönetici yalnızca ek uyarı ekleyebilir.
- Diyet etiketleri: malzeme diyet sınıfından türetilir; “glutensiz” için çapraz bulaşma onayı gerekir.

## 4. OBS entegrasyonu
- `GET /api/cafeteria-menu/active` ve `/{id}/download` uçları tespit edildi; oturumsuz istekte HTTP 401.
- Kimlik doğrulama atlatılmadı. Resmî salt okunur erişim talebi hazırlandı ([02-obs-erisim-talebi.md](02-obs-erisim-talebi.md)).
- İstemci ve zamanlanmış senkron hazır; token verilince otomatik çalışır. Şimdilik PDF yönetici panelinden yükleniyor.
- PDF okuma: gerçek 23–27.11.2026 menüsünde 30/30 kalem doğru okundu.
- **[EKİP]** Bilgi İşlem'e başvuru tarihi ve sonucu.

## 5. Uygulama
- Ekran görüntüleri: **[EKİP]** ana sayfa, haftalık menü, yemek detayı, anket, yönetici paneli (masaüstü + mobil).
- Fotoğraf kütüphanesi: **[EKİP]** iki hafta boyunca çekilen fotoğraf sayısı, çekim koşulları, AI ile yapılan iyileştirmeler.
- Besin verisi: **[EKİP]** TürKomp'tan girilen malzeme sayısı, onaylanan yemek sayısı.

## 6. Test
- Yazılım testleri: [test-raporu.md](test-raporu.md) Bölüm A (45 otomatik test, tarayıcı testleri, performans, düzeltilen 9 hata).
- **[EKİP]** Kullanıcı testi: [test-raporu.md](test-raporu.md) Bölüm B — gerçek yanıtlarla doldurulacak.

## 7. Sonuç ve tartışma
- **[EKİP]** Kullanıcı geri bildirimlerinden çıkan bulgular.
- Sınırlamalar: [test-raporu.md](test-raporu.md) §A6.
- Gelecek çalışmalar: OBS resmî entegrasyonu, OCR, fotoğrafların otomatik boyutlandırılması, gerçek reçetelerle
  besin değerlerinin doğrulanması, yemekhane personeliyle çapraz bulaşma kontrolü.

## 8. Kaynakça
- TürKomp — Ulusal Gıda Kompozisyon Veri Tabanı, Tarım ve Orman Bakanlığı. https://turkomp.tarimorman.gov.tr
- USDA FoodData Central. https://fdc.nal.usda.gov
- Avrupa Parlamentosu ve Konseyi, (AB) 1169/2011 sayılı Tüketicilere Gıda Bilgisi Sağlanmasına İlişkin Tüzük (Ek II, Ek XIII).
- **[EKİP]** Ders kaynakları.
