# Görsel Kaynakları

Sitedeki yemek fotoğrafları şimdilik **temsilîdir**: yemekhanede çekilmemiştir ve sitede "Temsilî görsel" etiketiyle
gösterilir. Tümü Wikimedia Commons'tan alınmış, serbest lisanslı fotoğraflardır. Görseller yalnızca Wikimedia'nın
ürettiği 800 piksel genişliğindeki küçültülmüş sürümleriyle kullanılmıştır; içerikleri değiştirilmemiştir.
Her yemeğin sayfasında fotoğrafın altında çeken kişi, lisans ve kaynak bağlantısı yazar.

| Yemek | Dosya (`frontend/assets/photos/`) | Çeken | Lisans | Kaynak |
|---|---|---|---|---|
| Bulgur Pilavı | bulgur-pilavi.jpg | E4024 | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Bulgur_pilav%C4%B1_(tel_sehriyeli).jpg) |
| Cacık | cacik.jpg | Rainer Zenz | CC BY-SA 3.0 | [Commons](https://commons.wikimedia.org/wiki/File:Cacik-1.jpg) |
| Domates Çorbası | domates-corbasi.jpg | E4024 | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Tomato_soup,_Turkish_style.jpg) |
| Domates Soslu Makarna | domates-soslu-makarna.jpg | HaJunkiyada | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Liat_Portal_for_Foodie_Disorder_-_Spaghetti_with_Tomato_Sauce.jpg) |
| Et Yahnisi | et-yahnisi.jpg (tas kebabı) | E4024 | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Tas_kebab%C4%B1.jpg) |
| Ezogelin Çorbası | ezogelin-corbasi.jpg | E4024 | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Ezogelin.jpg) |
| İrmik Helvası | irmik-helvasi.jpg | E4024 | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Irmik_helvas%C4%B1_(two_of).jpg) |
| Karnıyarık | karniyarik.jpg | E4024 | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:KARNIYARIK_in_Ankara.jpg) |
| Kuru Fasulye | kuru-fasulye.jpg | Miansari66 | CC0 | [Commons](https://commons.wikimedia.org/wiki/File:Kuru_Fasulye...JPG) |
| Mercimek Çorbası | mercimek-corbasi.jpg | E4024 | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Mercimek_%C3%A7orbas%C4%B1.jpg) |
| Mercimek Köftesi | mercimek-koftesi.jpg | E4024 | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Mercimek_k%C3%B6ftesi.jpg) |
| Mevsim Salata | mevsim-salata.jpg | E4024 | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Mevsim_salata.jpg) |
| Zeytinyağlı Türlü | sebzeli-turlu.jpg | E4024 | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:T%C3%BCrl%C3%BC_and_parsley.jpg) |
| Şehriyeli Pirinç Pilavı | sehriyeli-pirinc-pilavi.jpg | E4024 | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Orzo_pilav_from_Turkey.jpg) |
| Sütlaç | sutlac.jpg | E4024 | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:S%C3%BCtla%C3%A7_(Turkish_rice_pudding).jpeg) |
| Yayla Çorbası | yayla-corbasi.jpg | E4024 | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Yayla_%C3%A7orbas%C4%B1.jpg) |

**Fotoğrafı olmayan yemekler:** Tavuk Sote (uygun lisanslı fotoğraf bulunamadı) ve Tavuklu Sebzeli Makarna.
Bunlarda "Fotoğraf bekleniyor" çizimi gösterilir.

**Bilinen farklar:** Görseller temsilîdir ve tarifle birebir aynı olmayabilir. Örneğin makarna fotoğrafında
rendelenmiş peynir, pilav fotoğrafında kırmızı biber, bulgur pilavında tel şehriye vardır. Alerjen ve diyet
bilgisi için her zaman yemek sayfasındaki malzeme listesi esas alınır.

## Yemekhane fotoğrafları gelince

1. Fotoğrafı `frontend/assets/photos/<yemek-kodu>.jpg` adıyla değiştirin (ör. `mercimek-corbasi.jpg`).
2. `frontend/js/data/sample-data.js` içindeki `PHOTOS` tablosunda o satırı silin ve fotoğrafı
   `source: 'cafeteria'` olarak ekleyin (çekim tarihi ve çeken kişiyle). Sitede "Yemekhane fotoğrafı" etiketi görünür.
3. Bu tablodan ilgili satırı kaldırın.
