from app.services import nutrition as nut
from app.services.textnorm import normalize


def ing(diet="plant", gluten="none", n=(100, 10, 10, 1, 1, 0.1), allergens=()):
    return nut.Ingredient(key="x", tr="x", en="x", diet=diet, gluten=gluten,
                          allergens=list(allergens), n=list(n) if n else None, source="TurKomp")


def test_per_serving_is_sum_divided_by_servings():
    rows = [nut.Row(ing(n=(200, 20, 0, 10, 0, 0.5)), "a", 500), nut.Row(ing(n=(40, 1, 8, 0, 2, 0)), "b", 100)]
    c = nut.compute(rows, 5)
    # (200*5 + 40*1) / 5 = 208
    assert c["perServing"]["kcal"] == 208
    assert c["perServing"]["protein"] == (20 * 5 + 1) / 5
    assert c["complete"] is True


def test_missing_nutrient_is_none_not_zero():
    rows = [nut.Row(ing(), "a", 100), nut.Row(ing(n=None), "b", 50)]
    c = nut.compute(rows, 2)
    assert all(v is None for v in c["perServing"].values())
    assert c["complete"] is False and c["missingIngredients"] == ["b"]
    assert "nutrition" in c["missingFields"]


def test_diet_rules():
    plant = nut.Row(ing("plant"), "p", 100)
    dairy = nut.Row(ing("dairy_egg_honey"), "d", 100)
    meat = nut.Row(ing("meat_fish"), "m", 100)
    unknown = nut.Row(ing("unknown"), "u", 100)
    assert nut.compute([plant], 1)["diet"]["vegan"] is True
    v = nut.compute([plant, dairy], 1)["diet"]
    assert v["vegan"] is False and v["vegetarian"] is True
    assert nut.compute([plant, meat], 1)["diet"]["vegetarian"] is False
    assert nut.compute([plant, unknown], 1)["diet"]["vegetarian"] is False  # belirsizse etiket yok


def test_no_ingredients_means_no_labels_and_unknown_allergens():
    c = nut.compute([], None)
    assert c["diet"] == {"vegan": False, "vegetarian": False, "noGlutenIngredients": False, "glutenFreeVerified": False}
    assert c["allergensKnown"] is False


def test_gluten_requires_verification_for_gluten_free_claim():
    rows = [nut.Row(ing(), "a", 100)]
    assert nut.compute(rows, 1)["diet"]["glutenFreeVerified"] is False
    assert nut.compute(rows, 1, cross_contact_verified=True)["diet"]["glutenFreeVerified"] is True
    # Yönetici "gluten içerebilir" eklediyse "gluten içermeyen malzeme" etiketi de düşer
    c = nut.compute(rows, 1, extra_allergens=[{"code": "gluten", "level": "may_contain"}], cross_contact_verified=True)
    assert c["diet"]["noGlutenIngredients"] is False


def test_contains_beats_may_contain():
    rows = [nut.Row(ing(allergens=[{"code": "milk", "level": "may_contain"}]), "a", 10),
            nut.Row(ing(allergens=[{"code": "milk", "level": "contains"}]), "b", 10)]
    assert nut.compute(rows, 1)["allergens"] == [{"code": "milk", "level": "contains"}]


def test_turkish_normalization():
    assert normalize("  KURU FASULYE ") == "kuru fasulye"
    assert normalize("Şehriyeli Pirinç Pilavı") == "sehriyeli pirinc pilavi"
    assert normalize("İRMİK HELVASI") == "irmik helvasi"
    assert normalize("Tavuk-Sote (Bol Biberli)") == "tavuk sote bol biberli"
