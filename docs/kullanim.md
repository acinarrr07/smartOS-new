# Kullanım Kılavuzu

## 1. Öğrenci ve personel için

### Günün menüsü — Ana sayfa
- Açılışta **bugünün menüsü** gösterilir. Hafta sonu Pazartesi menüsü, bu hafta için menü yayımlanmadıysa en son menü
  “eski menü” uyarısıyla gösterilir.
- Her kartta: fotoğraf (yoksa “Fotoğraf bekleniyor”), yemek adı, kısa açıklama, porsiyon başı kalori,
  diyet etiketleri ve alerjen uyarısı.
- **Tepsimin besin özeti:** Kartlardaki **Tepsimde / Tepsime ekle** düğmesiyle aldığınız yemekleri seçin; sağdaki (mobilde
  aşağıdaki) kutu seçtiklerinizin toplam enerji, protein, karbonhidrat, yağ, lif ve tuz değerini gösterir.
  Yüzdeler 2000 kcal'lik yetişkin referans alımına göredir.

### Arama ve filtreler
- **Arama kutusu** tüm yemeklerde Türkçe veya İngilizce adla arar (“mercimek”, “chicken”). Türkçe karakter yazmasanız da bulur.
- **Filtreler** birlikte kullanılabilir: Vegan · Vejetaryen · Gluten içermeyen · Düşük kalorili (≤ 300 kcal) ·
  Yüksek proteinli (≥ 20 g) · Alerjensiz.
- **Alerjen hariç tut:** Örneğin “Süt” ve “Yumurta” seçerseniz bu alerjenleri içeren veya içerebilecek yemekler gizlenir.
  Alerjen bilgisi henüz girilmemiş yemekler de güvenlik için gizlenir.

### Haftalık menü
- Pazartesi–Cuma sekmeleri; klavyede ← → tuşlarıyla gün değiştirilebilir. Her günün toplam kalorisi başlıkta yazar.

### Yemek detayı
- Büyük fotoğraf, açıklama, porsiyon ve süreler, besin değerleri (enerji dağılımı halkası ve referans alım çubukları),
  porsiyon başı gramajlarıyla malzemeler, 14 alerjenin tablosu ve **tahmini tarif**.
- **Önemli:** Tarifler ve besin değerleri tahminidir, yemekhanenin gerçek reçetesi değildir. “Gluten içermeyen malzeme”
  etiketi çapraz bulaşma olmadığı anlamına gelmez; ciddi alerjiniz varsa yemekhane personeline danışın.

### Dil ve tema
- Sağ üstteki **TR / EN** düğmesi dili, ay/güneş simgesi açık/koyu temayı değiştirir. Seçiminiz hatırlanır.

### Anket
- Menüdeki **Anket** sayfasında 9 soruyu 1–5 arasında puanlayın, isterseniz yorum yazın ve onay kutusunu işaretleyin.
  Ad veya e-posta istenmez.

---

## 2. Yönetici (yemekhane / proje ekibi) için

Giriş: `http://<sunucu>:8000/admin/` (hesap oluşturma: [kurulum.md](kurulum.md)).

### Haftalık iş akışı
1. **Menüler → Menü PDF'i yükle:** OBS'den indirdiğiniz PDF'i seçip **Yükle ve oku**. Sistem günleri ve yemekleri okur;
   bilinen yemekleri bağlar, yenilerini “eksik veri” olarak açar. Aynı PDF iki kez işlenmez.
   OBS erişimi verildiğinde bu adım otomatikleşir.
2. **Eşleştirmeleri kontrol edin:** Menü sayfasında yanlış bağlanmış bir kalemi listeden doğru yemeğe **Bağla**.
   Bu yazılış bundan sonra hep o yemeğe eşleşir.
3. **Eksik veriler:** Listedeki her yemeği açın:
   - Örnek veride benzeri varsa **Örnek veriden doldur** ile başlayın (değerler “doğrulanmadı” olarak işaretli kalır).
   - Aynı yemek iki kayıt olarak açıldıysa **Şununla birleştir**.
   - Malzemeleri ve tarifin tamamı için gramajları girin; sağdaki **Canlı önizleme** besin değerlerini, etiketleri ve
     alerjenleri sitedekiyle aynı şekilde hesaplar.
   - Tahmini tarif adımlarını, İngilizce adı ve açıklamaları ekleyin.
   - Ortak fritöz gibi durumlar için alerjen **ek uyarısı** ekleyin. Gluten çapraz bulaşması kontrol edildiyse kutuyu işaretleyin.
   - Fotoğraf yükleyin: **yemekhane fotoğrafı** mı **temsilî görsel** mi olduğunu, çekim tarihini ve çekeni belirtin.
     AI ile ışık/renk iyileştirmesi yaptıysanız işaretleyip ne yapıldığını yazın.
   - Hepsi tamamsa durumu **Onaylı** yapıp kaydedin. Eksik bilgi varsa sistem onaylamaya izin vermez ve neyin eksik olduğunu söyler.
4. **Malzemeler:** Besin değerlerini 100 g başına girin. Kaynak (TürKomp / USDA FDC / etiket / tahmin) ve gıda kodu zorunludur.
   Bilinmeyen değeri boş bırakın. Malzeme değişince onu kullanan tüm yemekler yeniden hesaplanır.

### Diğer ekranlar
- **Genel bakış:** Sayılar, son menüler, OBS durumu ve **Şimdi kontrol et**.
- **Anket sonuçları:** Soru bazında ortalama/medyan/dağılım, yorumlar, **CSV indir**.
- **Sistem ve OBS:** **Yedek al ve indir**, OBS senkron geçmişi, işlem kayıtları (kim, ne zaman, ne yaptı).

### Silme kuralları
- Menüde kullanılmış bir yemek silinmez, **arşivlenir** (geçmiş menüler bozulmaz).
- Bir yemekte kullanılan malzeme silinemez.
- Menüyü silmek yemek kayıtlarına ve PDF dosyasına dokunmaz.
