"""Besin değeri, alerjen ve diyet motoru.

Kurallar (frontend/js/nutrition.js ve schema.sql görünümleriyle aynı):
  * Porsiyon başı değer = Σ(gramaj × 100 g değeri / 100) / porsiyon sayısı
  * Bir besin için herhangi bir malzemenin değeri yoksa o besin None olur — uydurulmaz.
  * Vegan: tüm malzemeler 'plant'. Vejetaryen: hiçbiri 'meat_fish' / 'unknown' değil.
  * Malzemesi olmayan yemek hiçbir diyet etiketi almaz; alerjen durumu "bilinmiyor".
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

KEYS = ("kcal", "protein", "carb", "fat", "fiber", "salt")

# AB 1169/2011 Ek XIII (yetişkin, 2000 kcal). Lif: EFSA yeterli alım düzeyi.
REFERENCE = {"kcal": 2000, "protein": 50, "carb": 260, "fat": 70, "fiber": 25, "salt": 6}
THRESHOLDS = {"lowKcal": 300, "highProtein": 20}

ALLERGEN_CODES = ("gluten", "milk", "egg", "peanut", "tree_nut", "soy", "fish",
                  "crustacean", "sesame", "celery", "mustard", "sulphite", "lupin", "mollusc")


@dataclass
class Ingredient:
    key: str
    tr: str
    en: str | None
    diet: str            # plant | dairy_egg_honey | meat_fish | unknown
    gluten: str          # none | contains | may_contain | unknown
    allergens: list[dict[str, str]] = field(default_factory=list)  # [{code, level}]
    n: list[float | None] | None = None   # 100 g başına, KEYS sırasıyla
    source: str | None = None


@dataclass
class Row:
    ing: Ingredient | None
    key: str
    grams: float | None


def compute(rows: list[Row], servings: int | None, *, extra_allergens: list[dict[str, str]] | None = None,
            cross_contact_verified: bool = False, has_photo: bool = False, has_steps: bool = False,
            has_en_name: bool = False) -> dict[str, Any]:
    has_recipe = bool(rows) and bool(servings) and servings > 0

    per_serving: dict[str, float | None] = {}
    missing: list[str] = []
    for idx, k in enumerate(KEYS):
        if not has_recipe:
            per_serving[k] = None
            continue
        total, ok = 0.0, True
        for r in rows:
            v = r.ing.n[idx] if (r.ing and r.ing.n is not None) else None
            if v is None or r.grams is None:
                ok = False
                if r.key not in missing:
                    missing.append(r.key)
                continue
            total += r.grams * v / 100
        per_serving[k] = total / servings if ok else None

    # Alerjenler: 'contains' baskın
    amap: dict[str, str] = {}

    def add(code: str, level: str) -> None:
        if amap.get(code) == "contains":
            return
        amap[code] = level

    for r in rows:
        for a in (r.ing.allergens if r.ing else []):
            add(a["code"], a["level"])
    for a in extra_allergens or []:
        add(a["code"], a["level"])
    allergens = [{"code": c, "level": amap[c]} for c in ALLERGEN_CODES if c in amap]

    unknown_ing = any(r.ing is None for r in rows)
    diets = [r.ing.diet if r.ing else "unknown" for r in rows]
    vegan = has_recipe and not unknown_ing and all(d == "plant" for d in diets)
    vegetarian = has_recipe and not unknown_ing and all(d in ("plant", "dairy_egg_honey") for d in diets)
    no_gluten = (has_recipe and not unknown_ing and all(r.ing.gluten == "none" for r in rows)
                 and "gluten" not in amap)

    complete = all(per_serving[k] is not None for k in KEYS)
    missing_fields = []
    if not has_photo:
        missing_fields.append("photo")
    if not rows:
        missing_fields.append("ingredients")
    if not has_steps:
        missing_fields.append("recipe")
    if not complete:
        missing_fields.append("nutrition")
    if not rows:
        missing_fields.append("allergens")
    if not has_en_name:
        missing_fields.append("translation")

    p, c, f = per_serving["protein"], per_serving["carb"], per_serving["fat"]
    macro = {"protein": p * 4, "carb": c * 4, "fat": f * 9} if None not in (p, c, f) else None
    kcal = per_serving["kcal"]

    sources: list[str] = []
    for r in rows:
        if r.ing and r.ing.source and r.ing.source not in sources:
            sources.append(r.ing.source)

    return {
        "perServing": per_serving,
        "complete": complete,
        "missingIngredients": missing,
        "allergens": allergens,
        "allergensKnown": has_recipe and not unknown_ing,
        "diet": {
            "vegan": vegan,
            "vegetarian": vegetarian,
            "noGlutenIngredients": no_gluten,
            "glutenFreeVerified": no_gluten and cross_contact_verified,
        },
        "lowKcal": kcal is not None and kcal <= THRESHOLDS["lowKcal"],
        "highProtein": p is not None and p >= THRESHOLDS["highProtein"],
        "macroEnergy": macro,
        "sources": sources,
        "missingFields": missing_fields,
        "portionRows": [
            {
                "key": r.key,
                "ing": {"tr": r.ing.tr, "en": r.ing.en} if r.ing else None,
                "recipeGrams": r.grams,
                "perPortion": (r.grams / servings) if (has_recipe and r.grams is not None) else None,
            }
            for r in rows
        ],
    }
