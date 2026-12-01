# Kullanıcı Anketi

Çevrimiçi form: uygulamadaki **Anket** sayfası (`/feedback.html`). Yanıtlar veri tabanına anonim olarak kaydedilir.
Kâğıt veya başka bir formla toplanırsa aynı soru sırası ve 1–5 ölçeği kullanılmalıdır; böylece CSV ile içe aktarılabilir
(`manage.py import-feedback`).

**Ölçek:** 1 = Hiç katılmıyorum · 2 = Katılmıyorum · 3 = Kararsızım · 4 = Katılıyorum · 5 = Tamamen katılıyorum

| # | Soru (TR) | Question (EN) | Alan adı |
|---|---|---|---|
| 1 | Uygulamayı kullanmak kolaydı. | The app was easy to use. | `q_ease_of_use` |
| 2 | Günün menüsünü kolayca bulabildim. | I could easily find today's menu. | `q_find_daily_menu` |
| 3 | Yemek detayları anlaşılırdı. | The dish details were clear. | `q_dish_details` |
| 4 | Besin değerleri yeterince açıktı. | The nutrition information was clear enough. | `q_nutrition_clarity` |
| 5 | Diyet filtreleri kullanışlıydı. | The diet filters were useful. | `q_diet_filters` |
| 6 | Fotoğraflar yeterliydi. | The photos were sufficient. | `q_photos` |
| 7 | Alerjen bilgileri anlaşılırdı. | The allergen information was easy to understand. | `q_allergen_clarity` |
| 8 | Uygulama hızlı çalıştı. | The app was fast. | `q_speed` |
| 9 | Genel olarak memnun kaldım. | Overall, I was satisfied. | `q_overall` |
| — | Eklemek istedikleriniz (isteğe bağlı, en fazla 2000 karakter) | Anything else? | `comment` |
| — | Yanıtlarımın anonim olarak proje raporunda kullanılmasını kabul ediyorum. (zorunlu) | Consent (required) | `consent` |

İçe aktarma için CSV sütunları: `submitted_at, lang, source, q_ease_of_use, …, q_overall, comment, consent`
(`consent` = 1 olmayan satırlar alınmaz).
