/*
 * Smart Meal Guide — ÖRNEK VERİ (Aşama 2)
 *
 * Bu dosyadaki her şey örnektir:
 *   - Menü gerçek OBS menüsü DEĞİLDİR; tarihler her açılışta içinde bulunulan haftaya uyarlanır.
 *   - Malzeme gramajları ve tarifler tahminidir; kurumun reçetesi değildir.
 *   - 100 g başına besin değerleri genel kaynaklardan alınmış yaklaşık değerlerdir ve
 *     henüz TürKomp ile doğrulanmamıştır (source: 'sample_unverified').
 * Aşama 3'te bu veri SQLite veri tabanına taşınacak ve API üzerinden gelecektir.
 */
window.SMG = window.SMG || {};

SMG.SAMPLE = (function () {
  // n: 100 g başına [kcal, protein g, karbonhidrat g, yağ g, lif g, tuz g]
  const I = (tr, en, diet, gluten, allergens, n) =>
    ({ tr, en, diet, gluten, allergens, n, source: 'sample_unverified' });
  const G = [{ code: 'gluten', level: 'contains' }];
  const M = [{ code: 'milk', level: 'contains' }];

  const ingredients = {
    lentil_red:     I('Kırmızı mercimek (kuru)', 'Red lentils (dry)', 'plant', 'none', [], [345, 24, 52, 2.0, 11, 0.02]),
    onion:          I('Kuru soğan', 'Onion', 'plant', 'none', [], [40, 1.1, 7.6, 0.1, 1.7, 0.01]),
    carrot:         I('Havuç', 'Carrot', 'plant', 'none', [], [41, 0.9, 6.8, 0.2, 2.8, 0.17]),
    butter:         I('Tereyağı', 'Butter', 'dairy_egg_honey', 'none', M, [717, 0.9, 0.1, 81, 0, 0.03]),
    sunflower_oil:  I('Ayçiçek yağı', 'Sunflower oil', 'plant', 'none', [], [884, 0, 0, 100, 0, 0]),
    olive_oil:      I('Zeytinyağı', 'Olive oil', 'plant', 'none', [], [884, 0, 0, 100, 0, 0]),
    wheat_flour:    I('Buğday unu', 'Wheat flour', 'plant', 'contains', G, [364, 10.3, 73, 1.0, 2.7, 0.01]),
    salt:           I('Tuz', 'Salt', 'plant', 'none', [], [0, 0, 0, 0, 0, 100]),
    tomato_paste:   I('Domates salçası', 'Tomato paste', 'plant', 'none', [], [82, 4.3, 14, 0.5, 4.1, 0.15]),
    tomato:         I('Domates', 'Tomato', 'plant', 'none', [], [18, 0.9, 2.7, 0.2, 1.2, 0.01]),
    beef:           I('Dana eti (kuşbaşı)', 'Beef, diced', 'meat_fish', 'none', [], [190, 19, 0, 12, 0, 0.17]),
    minced_beef:    I('Dana kıyma', 'Minced beef', 'meat_fish', 'none', [], [254, 17, 0, 20, 0, 0.17]),
    chicken_breast: I('Tavuk göğsü', 'Chicken breast', 'meat_fish', 'none', [], [120, 22.5, 0, 2.6, 0, 0.15]),
    bulgur:         I('Pilavlık bulgur (kuru)', 'Coarse bulgur (dry)', 'plant', 'contains', G, [342, 12.3, 63, 1.3, 12.5, 0.04]),
    rice:           I('Pirinç (kuru)', 'White rice (dry)', 'plant', 'none', [], [360, 6.6, 79, 0.6, 1.0, 0.01]),
    vermicelli:     I('Arpa şehriye', 'Wheat vermicelli', 'plant', 'contains', G, [371, 13, 73, 1.5, 3.2, 0.01]),
    pasta:          I('Makarna (kuru)', 'Dried pasta', 'plant', 'contains', G, [371, 13, 73, 1.5, 3.2, 0.01]),
    white_beans:    I('Kuru fasulye (kuru)', 'Dried white beans', 'plant', 'none', [], [333, 23.6, 45, 0.8, 15, 0.04]),
    potato:         I('Patates', 'Potato', 'plant', 'none', [], [77, 2.0, 15.4, 0.1, 2.2, 0.02]),
    eggplant:       I('Patlıcan', 'Aubergine', 'plant', 'none', [], [25, 1.0, 3.0, 0.2, 3.0, 0.01]),
    zucchini:       I('Kabak', 'Courgette', 'plant', 'none', [], [17, 1.2, 2.2, 0.3, 1.0, 0.02]),
    green_pepper:   I('Sivri biber', 'Green pepper', 'plant', 'none', [], [20, 0.9, 2.9, 0.2, 1.7, 0.01]),
    lettuce:        I('Marul', 'Cos lettuce', 'plant', 'none', [], [15, 1.4, 1.8, 0.2, 1.3, 0.07]),
    cucumber:       I('Salatalık', 'Cucumber', 'plant', 'none', [], [15, 0.7, 3.0, 0.1, 0.5, 0.01]),
    lemon_juice:    I('Limon suyu', 'Lemon juice', 'plant', 'none', [], [22, 0.4, 6.9, 0.2, 0.3, 0]),
    yogurt:         I('Yoğurt (tam yağlı)', 'Whole-milk yoghurt', 'dairy_egg_honey', 'none', M, [61, 3.5, 4.7, 3.3, 0, 0.11]),
    milk:           I('Süt (tam yağlı)', 'Whole milk', 'dairy_egg_honey', 'none', M, [61, 3.2, 4.8, 3.3, 0, 0.11]),
    sugar:          I('Toz şeker', 'Sugar', 'plant', 'none', [], [387, 0, 100, 0, 0, 0]),
    rice_flour:     I('Pirinç unu', 'Rice flour', 'plant', 'none', [], [366, 6.0, 80, 1.4, 2.4, 0]),
    egg:            I('Yumurta', 'Egg', 'dairy_egg_honey', 'none', [{ code: 'egg', level: 'contains' }], [143, 12.6, 0.7, 9.5, 0, 0.36]),
    semolina:       I('İrmik', 'Semolina', 'plant', 'contains', G, [360, 12.7, 69, 1.1, 3.9, 0.01]),
    walnut:         I('Ceviz içi', 'Walnuts', 'plant', 'none', [{ code: 'tree_nut', level: 'contains' }], [654, 15.2, 7, 65, 6.7, 0.01]),
    garlic:         I('Sarımsak', 'Garlic', 'plant', 'none', [], [149, 6.4, 31, 0.5, 2.1, 0.04]),
    parsley:        I('Maydanoz', 'Flat-leaf parsley', 'plant', 'none', [], [36, 3.0, 3.3, 0.8, 3.3, 0.14]),
    black_pepper:   I('Karabiber', 'Black pepper', 'plant', 'none', [], [251, 10, 39, 3.3, 25, 0.05]),
    chili_flakes:   I('Pul biber', 'Turkish chilli flakes', 'plant', 'none', [], [282, 12, 26, 15, 35, 0.2])
  };

  // S(faz, tr, en, sıcaklık °C | null, süre dk | null)
  const S = (phase, tr, en, temp = null, min = null) => ({ phase, tr, en, temp, min });

  const dishes = [
    {
      slug: 'mercimek-corbasi', category: 'soup', status: 'approved',
      tr: { name: 'Mercimek Çorbası', desc: 'Kırmızı mercimek, havuç ve soğanla hazırlanan, tereyağlı klasik süzme çorba.' },
      en: { name: 'Red Lentil Soup', desc: 'A classic puréed soup of red lentils, carrot and onion, finished with butter.' },
      portion_g: 250, servings: 10, prep: 10, cook: 35,
      ingredients: [['lentil_red', 400], ['onion', 150], ['carrot', 150], ['wheat_flour', 30], ['butter', 40], ['sunflower_oil', 30], ['tomato_paste', 20], ['salt', 15], ['black_pepper', 3]],
      steps: [
        S('prep', 'Mercimeği yıkayın; soğan ve havucu küp doğrayın.', 'Rinse the lentils; dice the onion and carrot.'),
        S('cook', 'Yağda soğan ve havucu kavurun, unu ve salçayı ekleyip 2 dakika çevirin.', 'Sweat the onion and carrot in oil, add the flour and paste and stir for 2 minutes.', null, 8),
        S('cook', 'Mercimeği ve yaklaşık 2,5 L sıcak suyu ekleyin, mercimek dağılana kadar pişirin.', 'Add the lentils and about 2.5 L hot water; simmer until the lentils collapse.', null, 25),
        S('serve', 'Blenderdan geçirin, tuz ve karabiberle tatlandırıp tereyağı ile servis edin.', 'Blend smooth, season and finish with butter.')
      ]
    },
    {
      slug: 'ezogelin-corbasi', category: 'soup', status: 'approved',
      tr: { name: 'Ezogelin Çorbası', desc: 'Mercimek, bulgur ve pirincin salça ve pul biberle buluştuğu Gaziantep usulü çorba.' },
      en: { name: 'Ezogelin Soup', desc: 'Red lentil, bulgur and rice soup with tomato paste and Turkish chilli flakes.' },
      portion_g: 250, servings: 10, prep: 10, cook: 40,
      ingredients: [['lentil_red', 300], ['bulgur', 60], ['rice', 40], ['onion', 150], ['tomato_paste', 40], ['butter', 30], ['sunflower_oil', 20], ['chili_flakes', 5], ['salt', 15]],
      steps: [
        S('prep', 'Mercimek, bulgur ve pirinci yıkayın; soğanı ince doğrayın.', 'Rinse the lentils, bulgur and rice; finely chop the onion.'),
        S('cook', 'Soğanı yağda kavurun, salçayı ekleyin; tahılları ve 2,5 L suyu ilave edin.', 'Soften the onion in oil, add the paste, then the grains and 2.5 L water.', null, 10),
        S('cook', 'Kısık ateşte tahıllar yumuşayana kadar pişirin.', 'Simmer gently until the grains are tender.', null, 30),
        S('serve', 'Tereyağında pul biberi kızdırıp üzerine gezdirin.', 'Sizzle the chilli flakes in butter and drizzle over.')
      ]
    },
    {
      slug: 'domates-corbasi', category: 'soup', status: 'approved',
      tr: { name: 'Domates Çorbası', desc: 'Taze domates ve sütle hazırlanan kremamsı kıvamlı çorba.' },
      en: { name: 'Cream of Tomato Soup', desc: 'Fresh tomatoes simmered and finished with milk for a silky texture.' },
      portion_g: 250, servings: 10, prep: 10, cook: 30,
      ingredients: [['tomato', 1500], ['wheat_flour', 60], ['butter', 50], ['milk', 300], ['tomato_paste', 30], ['salt', 14]],
      steps: [
        S('prep', 'Domateslerin kabuğunu soyup rendeleyin.', 'Peel and grate the tomatoes.'),
        S('cook', 'Tereyağında unu kavurun, salça ve domatesi ekleyip kaynatın.', 'Cook the flour in butter, add paste and tomatoes and bring to the boil.', null, 20),
        S('cook', 'Sütü yavaşça ekleyerek karıştırın ve tekrar kaynama noktasına getirin.', 'Whisk in the milk gradually and bring back to a simmer.', null, 10)
      ]
    },
    {
      slug: 'yayla-corbasi', category: 'soup', status: 'approved',
      tr: { name: 'Yayla Çorbası', desc: 'Yoğurt ve pirinçle yapılan, yumurta ile terbiyelenmiş geleneksel çorba.' },
      en: { name: 'Yayla Soup', desc: 'Traditional yoghurt and rice soup, thickened with an egg liaison.' },
      portion_g: 250, servings: 10, prep: 10, cook: 30,
      ingredients: [['yogurt', 800], ['rice', 100], ['wheat_flour', 40], ['egg', 50], ['butter', 40], ['salt', 14]],
      steps: [
        S('cook', 'Pirinci 2 L suda yumuşayana kadar haşlayın.', 'Simmer the rice in 2 L water until soft.', null, 20),
        S('prep', 'Yoğurt, un ve yumurtayı pürüzsüz olana kadar çırpın.', 'Whisk the yoghurt, flour and egg until smooth.'),
        S('cook', 'Terbiyeyi sıcak sudan alarak ılıtın, tencereye ekleyip sürekli karıştırarak kaynatın.', 'Temper the liaison with hot stock, add to the pot and stir constantly until it boils.', null, 10)
      ]
    },
    {
      slug: 'et-yahnisi', category: 'main', status: 'approved',
      tr: { name: 'Et Yahnisi', desc: 'Kuşbaşı dana etinin bol soğan ve salçayla ağır ateşte pişirildiği sulu yemek.' },
      en: { name: 'Turkish Beef & Onion Stew', desc: 'Diced beef braised slowly with plenty of onion and tomato paste.' },
      portion_g: 220, servings: 10, prep: 15, cook: 90,
      ingredients: [['beef', 1500], ['onion', 400], ['tomato_paste', 60], ['sunflower_oil', 50], ['salt', 14], ['black_pepper', 4]],
      steps: [
        S('prep', 'Eti kuşbaşı doğrayın, soğanları piyazlık kesin.', 'Dice the beef; slice the onions into half-moons.'),
        S('cook', 'Eti kendi suyunu çekene kadar mühürleyin, soğan ve salçayı ekleyin.', 'Sear the beef until its juices reduce, then add onion and paste.', null, 15),
        S('cook', 'Üzerini geçecek kadar sıcak su ekleyip kısık ateşte et yumuşayana kadar pişirin.', 'Cover with hot water and braise gently until tender.', null, 75)
      ]
    },
    {
      slug: 'tavuk-sote', category: 'main', status: 'approved',
      tr: { name: 'Tavuk Sote', desc: 'Tavuk göğsü, sivri biber ve domatesle hazırlanan hafif sote.' },
      en: { name: 'Chicken Sauté with Peppers', desc: 'Chicken breast sautéed with green peppers and tomato.' },
      portion_g: 250, servings: 10, prep: 15, cook: 30,
      ingredients: [['chicken_breast', 1500], ['green_pepper', 400], ['tomato', 500], ['onion', 300], ['sunflower_oil', 60], ['salt', 14], ['black_pepper', 4]],
      steps: [
        S('prep', 'Tavuğu kuşbaşı, sebzeleri iri doğrayın.', 'Cut the chicken into bite-size pieces; chop the vegetables.'),
        S('cook', 'Tavuğu yüksek ateşte suyunu salıp çekene kadar soteleyin.', 'Sauté the chicken over high heat until its juices evaporate.', null, 12),
        S('cook', 'Soğan, biber ve domatesi ekleyip sebzeler yumuşayana kadar pişirin.', 'Add onion, pepper and tomato; cook until the vegetables soften.', null, 18)
      ]
    },
    {
      slug: 'kuru-fasulye', category: 'main', status: 'approved',
      tr: { name: 'Kuru Fasulye', desc: 'Salçalı, etsiz hazırlanmış klasik kuru fasulye yemeği.' },
      en: { name: 'Turkish White Bean Stew', desc: 'Classic white beans braised in tomato paste — prepared without meat.' },
      portion_g: 250, servings: 10, prep: 720, cook: 90,
      ingredients: [['white_beans', 800], ['onion', 300], ['tomato_paste', 80], ['sunflower_oil', 80], ['chili_flakes', 5], ['salt', 15]],
      steps: [
        S('prep', 'Fasulyeyi bir gece önceden suya yatırın.', 'Soak the beans overnight.', null, 720),
        S('cook', 'Fasulyeyi yarı yumuşayana kadar haşlayıp süzün.', 'Par-boil the beans and drain.', null, 30),
        S('cook', 'Soğan ve salçayı kavurun, fasulye ve sıcak suyu ekleyip kısık ateşte pişirin.', 'Fry onion and paste, add beans and hot water, then simmer gently.', null, 60)
      ]
    },
    {
      slug: 'karniyarik', category: 'main', status: 'approved',
      tr: { name: 'Karnıyarık', desc: 'Kızartılmış patlıcanların kıymalı harçla doldurulup fırınlandığı klasik.' },
      en: { name: 'Karnıyarık — Stuffed Aubergine', desc: 'Fried aubergines filled with spiced minced beef and baked.' },
      portion_g: 260, servings: 10, prep: 25, cook: 50,
      ingredients: [['eggplant', 1500], ['minced_beef', 600], ['onion', 300], ['tomato', 400], ['green_pepper', 200], ['sunflower_oil', 200], ['tomato_paste', 30], ['salt', 15]],
      steps: [
        S('prep', 'Patlıcanları alacalı soyup tuzlu suda bekletin, kurulayın.', 'Peel the aubergines in stripes, soak in salted water and pat dry.', null, 20),
        S('cook', 'Patlıcanları yağda kızartın; kıyma, soğan ve domatesle harcı hazırlayın.', 'Fry the aubergines; cook the mince with onion and tomato for the filling.', null, 25),
        S('cook', 'Patlıcanları yarıp harçla doldurun, salçalı su ekleyip fırınlayın.', 'Split and fill the aubergines, add a little paste-water and bake.', 180, 25)
      ]
    },
    {
      slug: 'sebzeli-turlu', category: 'vegetarian_main', status: 'approved',
      tr: { name: 'Zeytinyağlı Türlü', desc: 'Patlıcan, kabak, patates ve biberin zeytinyağıyla pişirildiği mevsim sebzesi yemeği.' },
      en: { name: 'Türlü — Turkish Vegetable Stew', desc: 'Aubergine, courgette, potato and peppers braised in olive oil.' },
      portion_g: 300, servings: 10, prep: 20, cook: 45,
      ingredients: [['eggplant', 600], ['zucchini', 600], ['potato', 600], ['green_pepper', 300], ['tomato', 500], ['onion', 300], ['olive_oil', 120], ['tomato_paste', 30], ['salt', 14]],
      steps: [
        S('prep', 'Tüm sebzeleri iri küp doğrayın.', 'Cut all the vegetables into large dice.'),
        S('cook', 'Soğan ve salçayı zeytinyağında çevirin, sert sebzeleri ekleyin.', 'Soften onion and paste in olive oil; add the firmer vegetables first.', null, 10),
        S('cook', 'Kalan sebzeleri ve az su ekleyip kapağı kapalı pişirin.', 'Add the remaining vegetables and a little water; cook covered.', null, 35)
      ]
    },
    {
      slug: 'bulgur-pilavi', category: 'side', status: 'approved',
      tr: { name: 'Bulgur Pilavı', desc: 'Salçalı, soğanlı pilavlık bulgur.' },
      en: { name: 'Bulgur Pilaf', desc: 'Coarse bulgur cooked with onion and tomato paste.' },
      portion_g: 180, servings: 10, prep: 5, cook: 25,
      ingredients: [['bulgur', 700], ['onion', 150], ['tomato_paste', 40], ['sunflower_oil', 60], ['salt', 12]],
      steps: [
        S('cook', 'Soğanı yağda kavurup salçayı ekleyin.', 'Soften the onion in oil and add the paste.', null, 5),
        S('cook', 'Bulguru ve 1,4 L sıcak suyu ekleyin, suyunu çekene kadar pişirin.', 'Add bulgur and 1.4 L hot water; cook until absorbed.', null, 15),
        S('serve', 'Ocaktan alıp 10 dakika demlendirin.', 'Rest off the heat for 10 minutes.', null, 10)
      ]
    },
    {
      slug: 'sehriyeli-pirinc-pilavi', category: 'side', status: 'approved',
      tr: { name: 'Şehriyeli Pirinç Pilavı', desc: 'Tereyağında kavrulmuş arpa şehriyeli tane tane pilav.' },
      en: { name: 'Rice Pilaf with Toasted Vermicelli', desc: 'Buttery rice pilaf with golden toasted vermicelli.' },
      portion_g: 180, servings: 10, prep: 30, cook: 25,
      ingredients: [['rice', 700], ['vermicelli', 100], ['butter', 70], ['salt', 12]],
      steps: [
        S('prep', 'Pirinci ılık tuzlu suda 30 dakika bekletip süzün.', 'Soak the rice in warm salted water for 30 minutes and drain.', null, 30),
        S('cook', 'Şehriyeyi tereyağında kızarana kadar kavurun, pirinci ekleyip çevirin.', 'Toast the vermicelli in butter, add the rice and stir.', null, 5),
        S('cook', 'Sıcak suyu ekleyip kısık ateşte pişirin, demlendirin.', 'Add hot water, cook on low heat, then rest.', null, 20)
      ]
    },
    {
      slug: 'domates-soslu-makarna', category: 'side', status: 'approved',
      tr: { name: 'Domates Soslu Makarna', desc: 'Sarımsaklı, zeytinyağlı taze domates sosuyla makarna.' },
      en: { name: 'Pasta in Fresh Tomato Sauce', desc: 'Pasta tossed in a garlicky fresh tomato and olive oil sauce.' },
      portion_g: 230, servings: 10, prep: 10, cook: 20,
      ingredients: [['pasta', 900], ['tomato', 800], ['onion', 150], ['olive_oil', 70], ['garlic', 20], ['salt', 15]],
      steps: [
        S('cook', 'Makarnayı tuzlu suda haşlayıp süzün.', 'Boil the pasta in salted water and drain.', null, 10),
        S('cook', 'Soğan ve sarımsağı zeytinyağında çevirin, domatesi ekleyip sosu koyulaştırın.', 'Soften onion and garlic in olive oil, add tomato and reduce.', null, 15),
        S('serve', 'Makarnayı sosla harmanlayın.', 'Toss the pasta through the sauce.')
      ]
    },
    {
      slug: 'cacik', category: 'salad', status: 'approved',
      tr: { name: 'Cacık', desc: 'Yoğurt, salatalık ve sarımsakla hazırlanan serinletici meze.' },
      en: { name: 'Cacık — Yoghurt with Cucumber', desc: 'Cool yoghurt with cucumber, garlic and olive oil.' },
      portion_g: 200, servings: 10, prep: 10, cook: 0,
      ingredients: [['yogurt', 1500], ['cucumber', 600], ['garlic', 15], ['olive_oil', 30], ['salt', 10]],
      steps: [
        S('prep', 'Salatalığı rendeleyin veya küçük doğrayın, sarımsağı ezin.', 'Grate or finely dice the cucumber; crush the garlic.'),
        S('prep', 'Yoğurdu az suyla açıp tüm malzemeyle karıştırın.', 'Loosen the yoghurt with a little water and fold everything together.'),
        S('serve', 'Soğuk servis edin, üzerine zeytinyağı gezdirin.', 'Serve chilled with a drizzle of olive oil.')
      ]
    },
    {
      slug: 'mevsim-salata', category: 'salad', status: 'approved',
      tr: { name: 'Mevsim Salata', desc: 'Marul, domates, salatalık ve havucun limonlu zeytinyağıyla buluştuğu salata.' },
      en: { name: 'Seasonal Garden Salad', desc: 'Cos lettuce, tomato, cucumber and carrot with a lemon and olive oil dressing.' },
      portion_g: 180, servings: 10, prep: 15, cook: 0,
      ingredients: [['lettuce', 600], ['tomato', 500], ['cucumber', 400], ['carrot', 200], ['olive_oil', 80], ['lemon_juice', 60], ['salt', 10]],
      steps: [
        S('prep', 'Sebzeleri yıkayıp doğrayın.', 'Wash and cut the vegetables.'),
        S('serve', 'Zeytinyağı, limon ve tuzu çırpıp servisten hemen önce ekleyin.', 'Whisk oil, lemon and salt; dress just before serving.')
      ]
    },
    {
      slug: 'sutlac', category: 'dessert', status: 'approved',
      tr: { name: 'Sütlaç', desc: 'Süt ve pirinçle hazırlanan, pirinç unuyla koyulaştırılmış geleneksel tatlı.' },
      en: { name: 'Sütlaç — Turkish Rice Pudding', desc: 'Milk and rice pudding thickened with rice flour.' },
      portion_g: 200, servings: 10, prep: 10, cook: 45,
      ingredients: [['milk', 2000], ['rice', 150], ['sugar', 250], ['rice_flour', 50]],
      steps: [
        S('cook', 'Pirinci az suda yumuşayana kadar haşlayın.', 'Simmer the rice in a little water until soft.', null, 15),
        S('cook', 'Sütü ekleyip kaynatın; şekeri ve suyla açılmış pirinç ununu ekleyip koyulaşana kadar karıştırın.', 'Add milk and boil; stir in sugar and the rice-flour slurry until thick.', null, 30),
        S('serve', 'Kaselere paylaştırıp soğutun.', 'Portion into bowls and chill.')
      ]
    },
    {
      slug: 'irmik-helvasi', category: 'dessert', status: 'approved',
      tr: { name: 'Cevizli İrmik Helvası', desc: 'Tereyağında kavrulmuş irmiğin sütlü şerbetle demlendiği helva.' },
      en: { name: 'Semolina Halva with Walnuts', desc: 'Semolina toasted in butter, steeped in sweetened milk, with walnuts.' },
      portion_g: 120, servings: 10, prep: 5, cook: 35,
      ingredients: [['semolina', 500], ['butter', 200], ['sugar', 400], ['milk', 700], ['walnut', 60]],
      steps: [
        S('cook', 'Süt ve şekeri ısıtıp şerbeti hazırlayın.', 'Warm the milk with the sugar.', null, 5),
        S('cook', 'İrmik ve cevizi tereyağında renk alana kadar kavurun.', 'Toast the semolina and walnuts in butter until golden.', null, 20),
        S('cook', 'Sıcak şerbeti ekleyip kapağı kapalı demlendirin.', 'Add the hot milk, cover and let it steam.', null, 10)
      ]
    },
    {
      slug: 'mercimek-koftesi', category: 'vegetarian_main', status: 'approved',
      tr: { name: 'Mercimek Köftesi', desc: 'Kırmızı mercimek ve ince bulgurla yoğrulan, marulla servis edilen köfte.' },
      en: { name: 'Red Lentil & Bulgur Patties', desc: 'Kneaded red lentil and bulgur patties served with lettuce and lemon.' },
      portion_g: 200, servings: 10, prep: 40, cook: 20,
      ingredients: [['lentil_red', 300], ['bulgur', 300], ['onion', 200], ['tomato_paste', 60], ['olive_oil', 100], ['parsley', 100], ['lettuce', 200], ['lemon_juice', 40], ['chili_flakes', 8], ['salt', 12]],
      steps: [
        S('cook', 'Mercimeği suyunu çekene kadar haşlayın, sıcakken bulguru ekleyip demlendirin.', 'Cook the lentils until the water is absorbed; stir in the bulgur while hot and rest.', null, 20),
        S('prep', 'Soğan ve salçayı zeytinyağında kavurup karışıma ekleyin, yoğurun.', 'Fry onion and paste in olive oil, add to the mix and knead.', null, 25),
        S('serve', 'Maydanozu ekleyip köfte şekli verin, marul ve limonla servis edin.', 'Fold in parsley, shape and serve with lettuce and lemon.')
      ]
    },
    {
      // Yeni menüde görülen ama veri tabanında henüz bilgisi olmayan yemek örneği (Aşama 5 senaryosu)
      slug: 'tavuklu-sebzeli-makarna', category: 'main', status: 'incomplete',
      tr: { name: 'Tavuklu Sebzeli Makarna', desc: null },
      en: { name: null, desc: null },
      portion_g: null, servings: null, prep: null, cook: null,
      ingredients: [], steps: []
    }
  ];

  // Pazartesi → Cuma örnek menü (yemek slug'ları, PDF'teki sıra)
  const weekTemplate = [
    ['mercimek-corbasi', 'et-yahnisi', 'bulgur-pilavi', 'mevsim-salata', 'sutlac'],
    ['ezogelin-corbasi', 'tavuk-sote', 'sehriyeli-pirinc-pilavi', 'sebzeli-turlu', 'cacik'],
    ['domates-corbasi', 'kuru-fasulye', 'sehriyeli-pirinc-pilavi', 'mevsim-salata', 'irmik-helvasi'],
    ['yayla-corbasi', 'karniyarik', 'domates-soslu-makarna', 'mercimek-koftesi', 'cacik'],
    ['mercimek-corbasi', 'tavuklu-sebzeli-makarna', 'sebzeli-turlu', 'mevsim-salata', 'sutlac']
  ];

  // Temsilî fotoğraflar: Wikimedia Commons, serbest lisanslı. Yemekhanede çekilen fotoğraflar geldikçe
  // ilgili satır source: 'cafeteria' olacak şekilde değiştirilir. [çeken, lisans, lisans bağlantısı, kaynak sayfa]
  const PHOTOS = {
    'bulgur-pilavi': ['E4024', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:Bulgur_pilav%C4%B1_(tel_sehriyeli).jpg'],
    'cacik': ['Rainer Zenz', 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0/', 'https://commons.wikimedia.org/wiki/File:Cacik-1.jpg'],
    'domates-corbasi': ['E4024', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:Tomato_soup,_Turkish_style.jpg'],
    'domates-soslu-makarna': ['HaJunkiyada', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:Liat_Portal_for_Foodie_Disorder_-_Spaghetti_with_Tomato_Sauce.jpg'],
    'et-yahnisi': ['E4024', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:Tas_kebab%C4%B1.jpg'],
    'ezogelin-corbasi': ['E4024', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:Ezogelin.jpg'],
    'irmik-helvasi': ['E4024', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:Irmik_helvas%C4%B1_(two_of).jpg'],
    'karniyarik': ['E4024', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:KARNIYARIK_in_Ankara.jpg'],
    'kuru-fasulye': ['Miansari66', 'CC0', 'https://creativecommons.org/publicdomain/zero/1.0/', 'https://commons.wikimedia.org/wiki/File:Kuru_Fasulye...JPG'],
    'mercimek-corbasi': ['E4024', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:Mercimek_%C3%A7orbas%C4%B1.jpg'],
    'mercimek-koftesi': ['E4024', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:Mercimek_k%C3%B6ftesi.jpg'],
    'mevsim-salata': ['E4024', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:Mevsim_salata.jpg'],
    'sebzeli-turlu': ['E4024', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:T%C3%BCrl%C3%BC_and_parsley.jpg'],
    'sehriyeli-pirinc-pilavi': ['E4024', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:Orzo_pilav_from_Turkey.jpg'],
    'sutlac': ['E4024', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:S%C3%BCtla%C3%A7_(Turkish_rice_pudding).jpeg'],
    'yayla-corbasi': ['E4024', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:Yayla_%C3%A7orbas%C4%B1.jpg']
  };
  dishes.forEach(d => {
    const p = PHOTOS[d.slug];
    if (p) d.photo = { url: 'assets/photos/' + d.slug + '.jpg', source: 'representative', credit: p[0], license: p[1], licenseUrl: p[2], sourceUrl: p[3], sourceName: 'Wikimedia Commons' };
  });

  return { ingredients, dishes, weekTemplate };
})();
