# OBS Yemek Menüsü API Erişim Talebi — Taslak

> Bu bir taslaktır. Göndermeden önce ekip, danışman ve iletişim bilgilerini doldurun.

**Kime:** Antalya Bilim Üniversitesi Bilgi İşlem Daire Başkanlığı
**Konu:** Yemekhane menüsü için salt okunur API erişimi talebi (öğrenci projesi)

Sayın Yetkili,

[Ders kodu/adı] dersi kapsamında [danışman adı] danışmanlığında "SmartOS" adlı bir web uygulaması geliştiriyoruz. Uygulama, yemekhanede sunulan yemeklerin besin değerlerini, alerjen bilgilerini ve diyet uygunluğunu kullanıcılara göstermeyi amaçlamaktadır.

Haftalık menünün OBS'de yayımlandığını ve şu adreslerden sunulduğunu gördük:

- `GET https://obsapi.antalya.edu.tr/api/cafeteria-menu/active`
- `GET https://obsapi.antalya.edu.tr/api/cafeteria-menu/{id}/download`

Bu adresler oturum gerektirdiğinden (HTTP 401), uygulamamızın menüyü otomatik alabilmesi için aşağıdakilerden birini rica ediyoruz:

1. Yalnızca bu iki endpoint'e erişebilen **salt okunur** bir servis hesabı / API anahtarı, **veya**
2. Menünün herkese açık bir adreste (ör. üniversite web sitesi) yayımlanması.

Taahhütlerimiz:
- Erişim bilgisi yalnızca sunucu tarafında saklanır; kaynak koda veya herkese açık depoya eklenmez.
- İstek sıklığı en fazla birkaç saatte bir olacaktır.
- Öğrenci kişisel verilerine erişim talep etmiyoruz.
- Kişisel OBS hesap bilgileriyle otomatik giriş yapılmayacaktır.

Erişim mümkün değilse, menü PDF'ini yetkili bir kişinin manuel olarak sisteme yüklemesiyle devam edeceğiz.

Saygılarımızla,
[Ekip üyeleri, öğrenci numaraları, e-posta]
