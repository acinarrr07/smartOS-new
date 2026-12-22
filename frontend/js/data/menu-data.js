/*
 * SmartOS — YAYINDAKİ HAFTALIK MENÜ
 *
 * Menü (yemek adları, günler, sıra) yemekhanenin yayımladığı haftalık menü PDF'inden aynen alınmıştır.
 * Malzeme, gramaj, tarif, besin ve alerjen bilgileri TAHMİNİDİR; yemekhanenin reçetesi değildir ve
 * 100 g başına besin değerleri TürKomp ile doğrulanmamış yaklaşık değerlerdir.
 *
 * Yeni hafta geldiğinde:
 *   1. weekStart / weekEnd ve days bölümünü yeni PDF'e göre değiştirin (sıra: Pazartesi → Cuma).
 *   2. Daha önce tanımlanmamış yemekleri dishes listesine ekleyin. Eski yemekleri silmeyin; aramada kalır
 *      ve bir sonraki sefer yeniden kullanılır.
 * Burada tanımlı olmayan ortak yemekler (ör. mercimek-corbasi) js/data/sample-data.js dosyasından gelir.
 */
window.SMG = window.SMG || {};

SMG.MENU = (function () {
  // n: 100 g başına [kcal, protein g, karbonhidrat g, yağ g, lif g, tuz g]
  const I = (tr, en, diet, gluten, allergens, n) =>
    ({ tr, en, diet, gluten, allergens: allergens.map(code => ({ code, level: 'contains' })), n, source: 'sample_unverified' });

  const ingredients = {
    tarhana:       I('Tarhana (kuru)', 'Tarhana (dried yoghurt & wheat mix)', 'dairy_egg_honey', 'contains', ['gluten', 'milk'], [345, 12, 64, 4, 5, 2.5]),
    mushroom:      I('Kültür mantarı', 'Button mushrooms', 'plant', 'none', [], [22, 3.1, 2.3, 0.3, 1.0, 0.01]),
    anchovy:       I('Hamsi (temizlenmiş)', 'Anchovies, cleaned', 'meat_fish', 'none', ['fish'], [131, 20.4, 0, 4.8, 0, 0.26]),
    corn_flour:    I('Mısır unu', 'Maize flour', 'plant', 'none', [], [361, 6.9, 69.5, 3.9, 7.3, 0.01]),
    chicken_thigh: I('Tavuk but eti (derisiz)', 'Chicken thigh, skinless', 'meat_fish', 'none', [], [121, 19.7, 0, 4.1, 0, 0.24]),
    chicken_wing:  I('Tavuk kanat (kemiksiz ağırlık)', 'Chicken wings (edible weight)', 'meat_fish', 'none', [], [191, 17.5, 0, 12.8, 0, 0.21]),
    spinach:       I('Ispanak', 'Spinach', 'plant', 'none', [], [23, 2.9, 1.4, 0.4, 2.2, 0.2]),
    chickpeas:     I('Nohut (kuru)', 'Chickpeas (dry)', 'plant', 'none', [], [378, 20.5, 50.7, 6.0, 12.2, 0.06]),
    peas:          I('Bezelye', 'Green peas', 'plant', 'none', [], [81, 5.4, 8.8, 0.4, 5.7, 0.01]),
    kashar:        I('Kaşar peyniri', 'Kashar cheese', 'dairy_egg_honey', 'none', ['milk'], [374, 25, 2, 30, 0, 1.8]),
    corn_starch:   I('Mısır nişastası', 'Cornflour (starch)', 'plant', 'none', [], [381, 0.3, 90.4, 0.1, 0.9, 0.02]),
    cocoa:         I('Kakao', 'Cocoa powder', 'plant', 'none', [], [228, 19.6, 20.9, 13.7, 37, 0.05]),
    hazelnut:      I('Fındık içi', 'Hazelnuts', 'plant', 'none', ['tree_nut'], [628, 15, 7, 60.8, 9.7, 0]),
    apple:         I('Elma', 'Apple', 'plant', 'none', [], [52, 0.3, 11.4, 0.2, 2.4, 0]),
    orange:        I('Portakal', 'Orange', 'plant', 'none', [], [47, 0.9, 9.4, 0.1, 2.4, 0])
  };

  const S = (phase, tr, en, temp = null, min = null) => ({ phase, tr, en, temp, min });
  const may = (...codes) => codes.map(code => ({ code, level: 'may_contain' }));

  const dishes = [
    {
      slug: 'tarhana-corbasi', category: 'soup',
      tr: { name: 'Tarhana Çorbası', desc: 'Yoğurt, un ve sebzeyle mayalanıp kurutulan tarhanadan yapılan, tereyağlı geleneksel çorba.' },
      en: { name: 'Tarhana Soup', desc: 'Traditional soup of dried, fermented yoghurt, wheat and vegetables, finished with butter.' },
      portion_g: 250, prep: 30, cook: 25,
      ingredients: [['tarhana', 350], ['tomato_paste', 40], ['butter', 50], ['garlic', 10], ['salt', 8], ['chili_flakes', 3]],
      steps: [
        S('prep', 'Tarhanayı ılık suda bekleterek açın.', 'Soak the tarhana in lukewarm water until dissolved.', null, 30),
        S('cook', 'Salça ve sarımsağı tereyağında çevirin, tarhanayı ve yaklaşık 2,5 L suyu ekleyin.', 'Fry the paste and garlic in butter, then add the tarhana and about 2.5 L water.', null, 5),
        S('cook', 'Topaklanmaması için sürekli karıştırarak koyulaşana kadar pişirin.', 'Cook until thickened, stirring constantly to avoid lumps.', null, 20)
      ]
    },
    {
      slug: 'patlican-kebabi', category: 'main',
      tr: { name: 'Patlıcan Kebabı', desc: 'Patlıcan dilimleri ve köftenin domates sosuyla fırınlandığı kebap.' },
      en: { name: 'Aubergine Kebab', desc: 'Aubergine slices and beef meatballs baked with a tomato sauce.' },
      portion_g: 280, prep: 25, cook: 50, extraAllergens: may('gluten', 'egg'),
      ingredients: [['eggplant', 1500], ['minced_beef', 900], ['tomato', 400], ['green_pepper', 200], ['onion', 150], ['sunflower_oil', 80], ['tomato_paste', 40], ['salt', 14], ['black_pepper', 4]],
      steps: [
        S('prep', 'Patlıcanları kalın dilimleyin; kıymayı soğan ve baharatla yoğurup köfte yapın.', 'Slice the aubergines thickly; knead the mince with onion and seasoning and shape into patties.', null, 25),
        S('cook', 'Patlıcan ve köfteleri tepsiye sırayla dizin, biber ve domatesi ekleyip salçalı suyu gezdirin.', 'Arrange aubergine and patties alternately in a tray, add peppers and tomato and pour over the tomato sauce.'),
        S('cook', 'Patlıcanlar yumuşayana kadar fırınlayın.', 'Bake until the aubergines are tender.', 190, 50)
      ]
    },
    {
      slug: 'pirinc-pilavi', category: 'side',
      tr: { name: 'Pirinç Pilavı', desc: 'Tereyağıyla pişirilen sade pirinç pilavı.' },
      en: { name: 'Buttered Rice Pilaf', desc: 'Plain rice pilaf cooked with butter.' },
      portion_g: 180, prep: 30, cook: 25, extraAllergens: may('gluten'),
      ingredients: [['rice', 750], ['butter', 50], ['sunflower_oil', 20], ['salt', 12]],
      steps: [
        S('prep', 'Pirinci ılık tuzlu suda bekletip yıkayın ve süzün.', 'Soak the rice in warm salted water, rinse and drain.', null, 30),
        S('cook', 'Pirinci yağda birkaç dakika kavurun, sıcak suyu ekleyin.', 'Stir the rice in the fat for a few minutes, then add hot water.', null, 5),
        S('cook', 'Kısık ateşte suyunu çekene kadar pişirip demlendirin.', 'Cook on low heat until absorbed, then rest.', null, 20)
      ]
    },
    {
      slug: 'nohut', category: 'vegetarian_main',
      tr: { name: 'Nohut Yemeği', desc: 'Soğan ve salçayla pişirilen sulu nohut yemeği.' },
      en: { name: 'Turkish Chickpea Stew', desc: 'Chickpeas simmered with onion and tomato paste.' },
      portion_g: 220, prep: 720, cook: 80,
      ingredients: [['chickpeas', 600], ['onion', 250], ['tomato_paste', 70], ['sunflower_oil', 60], ['salt', 14], ['chili_flakes', 4]],
      steps: [
        S('prep', 'Nohutları bir gece önceden suya yatırın.', 'Soak the chickpeas overnight.', null, 720),
        S('cook', 'Nohutları yumuşayana kadar haşlayın.', 'Boil the chickpeas until tender.', null, 50),
        S('cook', 'Soğan ve salçayı kavurup nohutla birlikte kısık ateşte pişirin.', 'Fry the onion and paste, add the chickpeas and simmer.', null, 30)
      ]
    },
    {
      slug: 'acik-bufe-salata', category: 'salad',
      tr: { name: 'Açık Büfe Salata', desc: 'İçeriği günlük değişen salata büfesi. Değerler; marul, domates, salatalık ve havuçtan oluşan, az yağlı örnek bir tabak içindir.' },
      en: { name: 'Open Salad Buffet', desc: 'A salad buffet that changes daily. Values are for an example plate of lettuce, tomato, cucumber and carrot with a light dressing.' },
      portion_g: 150, prep: 20, cook: 0, dietVaries: true, extraAllergens: may('gluten', 'milk', 'egg', 'mustard', 'sesame'),
      ingredients: [['lettuce', 500], ['tomato', 400], ['cucumber', 300], ['carrot', 200], ['olive_oil', 50], ['lemon_juice', 50], ['salt', 6]],
      steps: [
        S('prep', 'Sebzeleri yıkayıp doğrayın ve ayrı kaplarda büfeye yerleştirin.', 'Wash and cut the vegetables and set them out in separate bowls.'),
        S('serve', 'Seçtiğiniz malzemelerle tabağınızı hazırlayın; sos eklerseniz kalori ve alerjenler değişir.', 'Build your own plate; adding a dressing changes both calories and allergens.')
      ]
    },
    {
      slug: 'elma', category: 'fruit',
      tr: { name: 'Elma', desc: 'Bir adet orta boy taze elma.' },
      en: { name: 'Apple', desc: 'One medium fresh apple.' },
      portion_g: 180, prep: 5, cook: 0,
      ingredients: [['apple', 1800]],
      steps: [S('serve', 'Yıkayıp bütün olarak servis edin.', 'Wash and serve whole.')]
    },
    {
      slug: 'mantar-corbasi', category: 'soup',
      tr: { name: 'Mantar Çorbası', desc: 'Mantar, süt ve tereyağlı meyaneyle hazırlanan kremamsı çorba.' },
      en: { name: 'Cream of Mushroom Soup', desc: 'Mushrooms in a creamy soup thickened with a butter roux and milk.' },
      portion_g: 250, prep: 10, cook: 30,
      ingredients: [['mushroom', 700], ['milk', 800], ['wheat_flour', 90], ['butter', 70], ['onion', 100], ['salt', 14], ['black_pepper', 3]],
      steps: [
        S('prep', 'Mantarları temizleyip ince dilimleyin.', 'Clean and thinly slice the mushrooms.'),
        S('cook', 'Soğan ve mantarı tereyağında soteleyin, unu ekleyip kavurun.', 'Sauté the onion and mushrooms in butter, then stir in the flour.', null, 12),
        S('cook', 'Süt ve sıcak suyu yavaşça ekleyip karıştırarak koyulaşana kadar pişirin.', 'Gradually whisk in the milk and hot water and cook until thickened.', null, 18)
      ]
    },
    {
      slug: 'tavuk-kavurma', category: 'main',
      tr: { name: 'Tavuk Kavurma', desc: 'Tavuk but etinin biber ve domatesle yüksek ateşte kavrulduğu yemek.' },
      en: { name: 'Pan-Fried Chicken Kavurma', desc: 'Chicken thigh pan-fried over high heat with peppers and tomato.' },
      portion_g: 220, prep: 15, cook: 30,
      ingredients: [['chicken_thigh', 1600], ['green_pepper', 300], ['tomato', 300], ['onion', 200], ['sunflower_oil', 60], ['salt', 14], ['black_pepper', 4]],
      steps: [
        S('prep', 'Tavuğu kuşbaşı, sebzeleri iri doğrayın.', 'Dice the chicken and roughly chop the vegetables.'),
        S('cook', 'Tavuğu suyunu salıp çekene kadar kavurun.', 'Fry the chicken until its juices have evaporated.', null, 18),
        S('cook', 'Soğan, biber ve domatesi ekleyip birlikte pişirin.', 'Add onion, pepper and tomato and cook together.', null, 12)
      ]
    },
    {
      slug: 'lazanya', category: 'side',
      tr: { name: 'Lazanya', desc: 'Kıymalı domates sosu, beşamel ve kaşarla katlanıp fırınlanan makarna.' },
      en: { name: 'Lasagne', desc: 'Pasta sheets layered with beef and tomato sauce, béchamel and kashar cheese.' },
      portion_g: 250, prep: 30, cook: 45, extraAllergens: may('egg'),
      ingredients: [['pasta', 500], ['minced_beef', 500], ['milk', 1000], ['tomato', 500], ['kashar', 200], ['onion', 150], ['wheat_flour', 80], ['butter', 80], ['tomato_paste', 40], ['sunflower_oil', 30], ['salt', 14]],
      steps: [
        S('cook', 'Kıymayı soğan, salça ve domatesle pişirip sosu hazırlayın.', 'Cook the mince with onion, paste and tomato to make the sauce.', null, 20),
        S('cook', 'Tereyağı, un ve sütle beşamel sos yapın.', 'Make a béchamel with the butter, flour and milk.', null, 10),
        S('prep', 'Lazanya yapraklarını kıymalı sos ve beşamelle kat kat dizin, üzerine kaşar serpin.', 'Layer the pasta sheets with the meat sauce and béchamel and top with cheese.', null, 10),
        S('cook', 'Üzeri kızarana kadar fırınlayın.', 'Bake until golden.', 180, 35)
      ]
    },
    {
      slug: 'ispanak-kavurma', category: 'side',
      tr: { name: 'Ispanak Kavurma', desc: 'Soğanla kavrulmuş ıspanak.' },
      en: { name: 'Sautéed Spinach', desc: 'Spinach sautéed with onion.' },
      portion_g: 170, prep: 15, cook: 20,
      ingredients: [['spinach', 2000], ['onion', 250], ['sunflower_oil', 70], ['garlic', 10], ['salt', 12], ['chili_flakes', 4]],
      steps: [
        S('prep', 'Ispanağı bol suda birkaç kez yıkayıp doğrayın.', 'Wash the spinach several times and chop it.', null, 15),
        S('cook', 'Soğanı yağda pembeleştirin.', 'Soften the onion in the oil.', null, 6),
        S('cook', 'Ispanağı ekleyip suyunu çekene kadar kavurun.', 'Add the spinach and cook until the liquid evaporates.', null, 14)
      ]
    },
    {
      slug: 'sekerpare', category: 'dessert',
      tr: { name: 'Şekerpare', desc: 'İrmikli hamurdan yapılan, fındıklı ve şerbetli geleneksel tatlı.' },
      en: { name: 'Şekerpare — Semolina Cookies in Syrup', desc: 'Soft semolina cookies topped with a hazelnut and soaked in syrup.' },
      portion_g: 110, prep: 20, cook: 35,
      ingredients: [['wheat_flour', 350], ['sugar', 550], ['butter', 180], ['semolina', 80], ['egg', 60], ['hazelnut', 20], ['lemon_juice', 5]],
      steps: [
        S('cook', 'Şeker, su ve limon suyunu kaynatıp şerbeti soğutun.', 'Boil the sugar, water and lemon juice and let the syrup cool.', null, 10),
        S('prep', 'Diğer malzemeleri yoğurup yuvarlayın, üzerlerine birer fındık bastırın.', 'Knead the remaining ingredients, roll into balls and press a hazelnut on each.', null, 20),
        S('cook', 'Kızarana kadar fırınlayın, sıcakken soğuk şerbeti dökün.', 'Bake until golden and pour the cold syrup over while hot.', 175, 25)
      ]
    },
    {
      slug: 'hamsi', category: 'main',
      tr: { name: 'Hamsi', desc: 'Mısır ununa bulanıp kızartılan Karadeniz usulü hamsi.' },
      en: { name: 'Fried Anchovies', desc: 'Black Sea style anchovies coated in maize flour and fried.' },
      portion_g: 180, prep: 20, cook: 15, extraAllergens: may('gluten'),
      ingredients: [['anchovy', 1600], ['corn_flour', 200], ['sunflower_oil', 150], ['salt', 14]],
      steps: [
        S('prep', 'Hamsileri temizleyip yıkayın, süzün ve tuzlayın.', 'Clean, rinse, drain and salt the anchovies.', null, 20),
        S('prep', 'Mısır ununa bulayın.', 'Coat in maize flour.'),
        S('cook', 'Kızgın yağda iki tarafını da kızartın.', 'Fry in hot oil on both sides.', null, 10)
      ]
    },
    {
      slug: 'makarna', category: 'side',
      tr: { name: 'Makarna', desc: 'Az yağla harmanlanmış sade haşlanmış makarna.' },
      en: { name: 'Plain Pasta', desc: 'Boiled pasta tossed in a little oil.' },
      portion_g: 200, prep: 5, cook: 15, extraAllergens: may('egg', 'milk'),
      ingredients: [['pasta', 800], ['sunflower_oil', 50], ['salt', 14]],
      steps: [
        S('cook', 'Makarnayı bol tuzlu suda haşlayıp süzün.', 'Boil the pasta in plenty of salted water and drain.', null, 12),
        S('serve', 'Yağla harmanlayıp sıcak servis edin.', 'Toss in the oil and serve hot.')
      ]
    },
    {
      slug: 'mini-patates', category: 'side',
      tr: { name: 'Mini Patates', desc: 'Kabuğuyla fırınlanmış küçük patatesler.' },
      en: { name: 'Roast Baby Potatoes', desc: 'Small potatoes roasted in their skins.' },
      portion_g: 170, prep: 10, cook: 40, extraAllergens: may('gluten'),
      ingredients: [['potato', 1800], ['sunflower_oil', 80], ['salt', 12], ['black_pepper', 3], ['chili_flakes', 4]],
      steps: [
        S('prep', 'Patatesleri yıkayıp yağ ve baharatla harmanlayın.', 'Wash the potatoes and toss with the oil and seasoning.', null, 10),
        S('cook', 'Dışı kızarıp içi yumuşayana kadar fırınlayın.', 'Roast until golden outside and soft inside.', 200, 40)
      ]
    },
    {
      slug: 'halka-tatli', category: 'dessert',
      tr: { name: 'Halka Tatlı', desc: 'Halka biçiminde kızartılıp şerbete atılan çıtır hamur tatlısı.' },
      en: { name: 'Halka — Fried Dough Rings in Syrup', desc: 'Crisp fried choux-style dough rings soaked in syrup.' },
      portion_g: 110, prep: 25, cook: 30, extraAllergens: may('milk', 'tree_nut'),
      ingredients: [['wheat_flour', 300], ['sugar', 500], ['egg', 200], ['sunflower_oil', 170], ['semolina', 40], ['corn_starch', 30], ['lemon_juice', 5], ['salt', 2]],
      steps: [
        S('cook', 'Şerbeti kaynatıp soğumaya bırakın.', 'Boil the syrup and leave to cool.', null, 10),
        S('prep', 'Suyu ve unu pişirip hamuru soğutun; yumurta, irmik ve nişastayı yedirin.', 'Cook the water and flour into a dough, cool, then beat in the eggs, semolina and starch.', null, 25),
        S('cook', 'Hamuru halka şeklinde yağa sıkıp kızartın, sıcakken şerbete atın.', 'Pipe rings into the oil, fry until golden and drop into the syrup while hot.', null, 20)
      ]
    },
    {
      slug: 'sehriyeli-tavuk-corbasi', category: 'soup',
      tr: { name: 'Şehriyeli Tavuk Çorbası', desc: 'Didiklenmiş tavuk ve şehriyeyle hazırlanan limonlu çorba.' },
      en: { name: 'Chicken & Vermicelli Soup', desc: 'Shredded chicken and vermicelli soup with lemon.' },
      portion_g: 250, prep: 10, cook: 40, extraAllergens: may('egg', 'celery'),
      ingredients: [['chicken_breast', 400], ['vermicelli', 200], ['carrot', 100], ['butter', 40], ['wheat_flour', 30], ['lemon_juice', 40], ['salt', 14], ['black_pepper', 3]],
      steps: [
        S('cook', 'Tavuğu haşlayıp didikleyin, suyunu ayırın.', 'Poach and shred the chicken, keeping the stock.', null, 25),
        S('cook', 'Unu tereyağında kavurun, tavuk suyunu ve havucu ekleyin.', 'Cook the flour in butter, then add the stock and carrot.', null, 5),
        S('cook', 'Şehriyeyi ve tavuğu ekleyip pişirin, limonla tamamlayın.', 'Add the vermicelli and chicken, cook and finish with lemon.', null, 10)
      ]
    },
    {
      slug: 'urfa-kebabi', category: 'main',
      tr: { name: 'Urfa Kebabı', desc: 'Kıymanın şişe sarılıp ızgarada pişirildiği acısız kebap.' },
      en: { name: 'Urfa Kebab', desc: 'Mild minced-meat kebab moulded onto skewers and grilled.' },
      portion_g: 180, prep: 30, cook: 15, extraAllergens: may('gluten'),
      ingredients: [['minced_beef', 1500], ['onion', 200], ['tomato', 300], ['green_pepper', 200], ['salt', 15], ['black_pepper', 5]],
      steps: [
        S('prep', 'Kıymayı tuz ve baharatla yoğurup dinlendirin.', 'Knead the mince with salt and seasoning and rest.', null, 30),
        S('cook', 'Şişlere sarıp ızgarada çevirerek pişirin.', 'Mould onto skewers and grill, turning.', null, 12),
        S('serve', 'Közlenmiş domates, biber ve soğanla servis edin.', 'Serve with grilled tomato, pepper and onion.')
      ]
    },
    {
      slug: 'mantar-sote', category: 'side',
      tr: { name: 'Mantar Sote', desc: 'Biber ve soğanla sotelenmiş mantar.' },
      en: { name: 'Sautéed Mushrooms', desc: 'Mushrooms sautéed with pepper and onion.' },
      portion_g: 160, prep: 10, cook: 20,
      ingredients: [['mushroom', 1500], ['green_pepper', 250], ['onion', 200], ['sunflower_oil', 60], ['salt', 11], ['black_pepper', 3]],
      steps: [
        S('prep', 'Mantar, biber ve soğanı doğrayın.', 'Chop the mushrooms, pepper and onion.'),
        S('cook', 'Soğan ve biberi yağda çevirin.', 'Soften the onion and pepper in oil.', null, 6),
        S('cook', 'Mantarı ekleyip yüksek ateşte suyunu çekene kadar soteleyin.', 'Add the mushrooms and sauté over high heat until dry.', null, 14)
      ]
    },
    {
      slug: 'portakal', category: 'fruit',
      tr: { name: 'Portakal', desc: 'Bir adet orta boy taze portakal.' },
      en: { name: 'Orange', desc: 'One medium fresh orange.' },
      portion_g: 180, prep: 5, cook: 0,
      ingredients: [['orange', 1800]],
      steps: [S('serve', 'Yıkayıp bütün veya dilimlenmiş olarak servis edin.', 'Wash and serve whole or sliced.')]
    },
    {
      slug: 'sebze-corbasi', category: 'soup',
      tr: { name: 'Sebze Çorbası', desc: 'Havuç, patates ve kabakla hazırlanan mevsim sebzesi çorbası.' },
      en: { name: 'Vegetable Soup', desc: 'Seasonal soup of carrot, potato and courgette.' },
      portion_g: 250, prep: 15, cook: 35, extraAllergens: may('celery'),
      ingredients: [['carrot', 300], ['potato', 400], ['zucchini', 300], ['onion', 150], ['wheat_flour', 50], ['butter', 50], ['tomato_paste', 20], ['salt', 14]],
      steps: [
        S('prep', 'Sebzeleri küçük küp doğrayın.', 'Dice the vegetables finely.', null, 15),
        S('cook', 'Soğanı tereyağında kavurun, un ve salçayı ekleyin.', 'Soften the onion in butter, then add the flour and paste.', null, 6),
        S('cook', 'Sebzeleri ve sıcak suyu ekleyip yumuşayana kadar pişirin.', 'Add the vegetables and hot water and cook until tender.', null, 28)
      ]
    },
    {
      slug: 'tavuk-kanat', category: 'main',
      tr: { name: 'Tavuk Kanat', desc: 'Salçalı ve baharatlı sosla marine edilip fırınlanan tavuk kanat.' },
      en: { name: 'Roast Chicken Wings', desc: 'Chicken wings marinated in a spiced tomato sauce and roasted.' },
      portion_g: 200, prep: 60, cook: 40, extraAllergens: may('milk'),
      ingredients: [['chicken_wing', 1800], ['tomato_paste', 50], ['sunflower_oil', 30], ['garlic', 15], ['salt', 15], ['chili_flakes', 6], ['black_pepper', 4]],
      steps: [
        S('prep', 'Kanatları salça, yağ, sarımsak ve baharatla karıştırıp dinlendirin.', 'Mix the wings with the paste, oil, garlic and spices and marinate.', null, 60),
        S('cook', 'Kızarana kadar fırınlayın.', 'Roast until browned.', 200, 40)
      ]
    },
    {
      slug: 'bezelye-sote', category: 'side',
      tr: { name: 'Bezelye Sote', desc: 'Havuç ve soğanla sotelenmiş bezelye.' },
      en: { name: 'Sautéed Peas', desc: 'Green peas sautéed with carrot and onion.' },
      portion_g: 170, prep: 10, cook: 25,
      ingredients: [['peas', 1300], ['carrot', 250], ['onion', 200], ['sunflower_oil', 60], ['salt', 12]],
      steps: [
        S('prep', 'Havuç ve soğanı küçük doğrayın.', 'Finely dice the carrot and onion.'),
        S('cook', 'Soğan ve havucu yağda soteleyin.', 'Sauté the onion and carrot in oil.', null, 8),
        S('cook', 'Bezelyeyi ekleyip yumuşayana kadar pişirin.', 'Add the peas and cook until tender.', null, 17)
      ]
    },
    {
      slug: 'islak-kek', category: 'dessert',
      tr: { name: 'Islak Kek', desc: 'Üzerine kakaolu sos dökülen yumuşak kek.' },
      en: { name: 'Turkish Wet Chocolate Cake', desc: 'Soft cocoa cake soaked in a chocolate sauce.' },
      portion_g: 110, prep: 15, cook: 35, extraAllergens: may('tree_nut', 'soy'),
      ingredients: [['wheat_flour', 260], ['sugar', 280], ['milk', 350], ['egg', 180], ['sunflower_oil', 150], ['cocoa', 45]],
      steps: [
        S('prep', 'Yumurta ve şekeri çırpın; süt, yağ ve kakaoyu ekleyip bir bardağını sos için ayırın.', 'Whisk the eggs and sugar, add the milk, oil and cocoa and set one cup aside for the sauce.', null, 10),
        S('cook', 'Kalan karışıma unu ekleyip fırınlayın.', 'Add the flour to the rest and bake.', 175, 35),
        S('serve', 'Ayırdığınız sosu ılık kekin üzerine dökün.', 'Pour the reserved sauce over the warm cake.')
      ]
    }
  ];
  dishes.forEach(d => { d.status = 'approved'; d.servings = 10; d.isSample = false; });

  // Temsilî fotoğraflar (Wikimedia Commons): [çeken, lisans, lisans bağlantısı, kaynak sayfa]
  const PHOTOS = {
    'tarhana-corbasi': ['E4024', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:Tarhana_%C3%A7orbas%C4%B1_-_Ankara.jpg'],
    'mantar-corbasi': ['E4024', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:Mantar_%C3%A7orbas%C4%B1.jpg'],
    'sebze-corbasi': ['Kobako', 'CC BY-SA 2.5', 'https://creativecommons.org/licenses/by-sa/2.5', 'https://commons.wikimedia.org/wiki/File:Gem%C3%BCsecremesuppe.jpg'],
    'sehriyeli-tavuk-corbasi': ['Hoyabird8', 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0', 'https://commons.wikimedia.org/wiki/File:Chicken_Noodle_Soup.jpg'],
    'patlican-kebabi': ['E4024', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:Patl%C4%B1can_kebap.jpg'],
    'urfa-kebabi': ['Anatolianpride', 'Public domain', '', 'https://commons.wikimedia.org/wiki/File:Adana_kebab.jpg'],
    'hamsi': ['E4024', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:Hamsi_tava_-_Ankara.jpg'],
    'tavuk-kanat': ['E4024', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:Tavuk_kanat.jpg'],
    'lazanya': ['jules / stonesoup', 'CC BY 2.0', 'https://creativecommons.org/licenses/by/2.0', 'https://commons.wikimedia.org/wiki/File:Lasagne_-_stonesoup.jpg'],
    'bezelye-sote': ['E4024', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:Bezelye_yeme%C4%9Fi.jpg'],
    'acik-bufe-salata': ['HNBS', 'CC0', 'http://creativecommons.org/publicdomain/zero/1.0/deed.en', 'https://commons.wikimedia.org/wiki/File:Salad-bar-2094459_1920.jpg'],
    'elma': ['Abhijit Tembhekar from Mumbai, India', 'CC BY 2.0', 'https://creativecommons.org/licenses/by/2.0', 'https://commons.wikimedia.org/wiki/File:Red_Apple.jpg'],
    'portakal': ['Ivar Leidus', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:Oranges_-_whole-halved-segment.jpg'],
    'sekerpare': ['August.Kollmann', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:%C5%9Eekerpare_mit_Mandel.jpg'],
    'halka-tatli': ['Zeynel Cebeci', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:Halka_ve_Tulumba_tatl%C4%B1s%C4%B1.jpg'],
    'islak-kek': ['Gdr (düzenleyen: Lyzzy)', 'CC BY-SA 3.0', 'http://creativecommons.org/licenses/by-sa/3.0/', 'https://commons.wikimedia.org/wiki/File:Chocolate_brownies_without_table.jpg']
  };
  dishes.forEach(d => {
    const p = PHOTOS[d.slug];
    if (p) d.photo = { url: 'assets/photos/' + d.slug + '.jpg', source: 'representative', credit: p[0], license: p[1], licenseUrl: p[2], sourceUrl: p[3], sourceName: 'Wikimedia Commons' };
  });

  return {
    weekStart: '2026-12-21',
    weekEnd: '2026-12-25',
    // Pazartesi → Cuma; her gün PDF'teki sırayla
    days: [
      ['tarhana-corbasi', 'patlican-kebabi', 'pirinc-pilavi', 'nohut', 'acik-bufe-salata', 'elma'],
      ['mantar-corbasi', 'tavuk-kavurma', 'lazanya', 'ispanak-kavurma', 'acik-bufe-salata', 'sekerpare'],
      ['mercimek-corbasi', 'hamsi', 'makarna', 'mini-patates', 'acik-bufe-salata', 'halka-tatli'],
      ['sehriyeli-tavuk-corbasi', 'urfa-kebabi', 'bulgur-pilavi', 'mantar-sote', 'acik-bufe-salata', 'portakal'],
      ['sebze-corbasi', 'tavuk-kanat', 'pirinc-pilavi', 'bezelye-sote', 'acik-bufe-salata', 'islak-kek']
    ],
    ingredients,
    dishes
  };
})();
