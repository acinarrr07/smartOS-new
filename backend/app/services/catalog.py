"""Yemek kataloğu: veri tabanından okuma, API biçimine dönüştürme, besin önbelleği."""
from __future__ import annotations

import json
import sqlite3
from typing import Any

from . import nutrition as nut
from .textnorm import normalize


def load_ingredients(con: sqlite3.Connection) -> dict[int, nut.Ingredient]:
    out: dict[int, nut.Ingredient] = {}
    for r in con.execute(
        """SELECT i.id, i.name_tr, i.name_en, i.diet_class, i.gluten,
                  n.energy_kcal, n.protein_g, n.carb_g, n.fat_g, n.fiber_g, n.salt_g, n.source
             FROM ingredients i LEFT JOIN ingredient_nutrients n ON n.ingredient_id = i.id"""
    ):
        has_n = r["source"] is not None
        out[r["id"]] = nut.Ingredient(
            key=str(r["id"]), tr=r["name_tr"], en=r["name_en"], diet=r["diet_class"], gluten=r["gluten"],
            n=[r["energy_kcal"], r["protein_g"], r["carb_g"], r["fat_g"], r["fiber_g"], r["salt_g"]] if has_n else None,
            source=r["source"],
        )
    for r in con.execute("SELECT ingredient_id, allergen_code, level FROM ingredient_allergens"):
        if r["ingredient_id"] in out:
            out[r["ingredient_id"]].allergens.append({"code": r["allergen_code"], "level": r["level"]})
    return out


def _dish_dict(con: sqlite3.Connection, d: sqlite3.Row, ings: dict[int, nut.Ingredient]) -> dict[str, Any]:
    rows = [
        nut.Row(ing=ings.get(r["ingredient_id"]), key=str(r["ingredient_id"]), grams=r["amount_g"])
        for r in con.execute(
            "SELECT ingredient_id, amount_g FROM dish_ingredients WHERE dish_id = ? ORDER BY position, id", (d["id"],))
    ]
    steps = [
        {"phase": s["phase"], "tr": s["text_tr"], "en": s["text_en"], "temp": s["temperature_c"], "min": s["duration_min"]}
        for s in con.execute(
            "SELECT phase, text_tr, text_en, temperature_c, duration_min FROM recipe_steps WHERE dish_id = ? ORDER BY step_no",
            (d["id"],))
    ]
    extra = [{"code": r["allergen_code"], "level": r["level"]} for r in con.execute(
        "SELECT allergen_code, level FROM dish_allergen_overrides WHERE dish_id = ?", (d["id"],))]
    ph = con.execute(
        "SELECT file_name, source, taken_at, ai_enhanced FROM dish_photos WHERE dish_id = ? AND is_primary = 1",
        (d["id"],)).fetchone()
    photo = {"url": f"/media/photos/{ph['file_name']}", "source": ph["source"], "takenAt": ph["taken_at"],
             "aiEnhanced": bool(ph["ai_enhanced"])} if ph else None

    calc = nut.compute(
        rows, d["recipe_servings"], extra_allergens=extra,
        cross_contact_verified=bool(d["gluten_cross_contact_verified"]),
        has_photo=photo is not None, has_steps=bool(steps), has_en_name=bool(d["name_en"]),
    )
    return {
        "id": d["id"],
        "slug": d["slug"],
        "category": d["category"],
        "status": d["status"],
        "isSample": bool(d["is_sample"]),
        "tr": {"name": d["name_tr"], "desc": d["description_tr"]},
        "en": {"name": d["name_en"], "desc": d["description_en"]},
        "portion_g": d["portion_g"],
        "servings": d["recipe_servings"],
        "prep": d["prep_min"],
        "cook": d["cook_min"],
        "crossContactVerified": bool(d["gluten_cross_contact_verified"]),
        "photo": photo,
        "steps": steps,
        "calc": calc,
    }


def list_dishes(con: sqlite3.Connection, include_archived: bool = False) -> list[dict[str, Any]]:
    ings = load_ingredients(con)
    q = "SELECT * FROM dishes" + ("" if include_archived else " WHERE status <> 'archived'") + " ORDER BY name_tr"
    return [_dish_dict(con, d, ings) for d in con.execute(q).fetchall()]


def get_dish(con: sqlite3.Connection, slug: str) -> dict[str, Any] | None:
    d = con.execute("SELECT * FROM dishes WHERE slug = ? AND status <> 'archived'", (slug,)).fetchone()
    return _dish_dict(con, d, load_ingredients(con)) if d else None


def get_dishes_by_ids(con: sqlite3.Connection, ids: set[int]) -> dict[int, dict[str, Any]]:
    if not ids:
        return {}
    ings = load_ingredients(con)
    marks = ",".join("?" * len(ids))
    return {d["id"]: _dish_dict(con, d, ings)
            for d in con.execute(f"SELECT * FROM dishes WHERE id IN ({marks})", tuple(ids)).fetchall()}


def matches(dish: dict[str, Any], f: dict[str, Any]) -> bool:
    """frontend/js/nutrition.js → matches() ile aynı filtre kuralları."""
    c = dish["calc"]
    if f.get("vegan") and not c["diet"]["vegan"]:
        return False
    if f.get("vegetarian") and not c["diet"]["vegetarian"]:
        return False
    if f.get("glutenFree") and not c["diet"]["noGlutenIngredients"]:
        return False
    if f.get("lowKcal") and not c["lowKcal"]:
        return False
    if f.get("highProtein") and not c["highProtein"]:
        return False
    if f.get("allergenFree") and not (c["allergensKnown"] and not c["allergens"]):
        return False
    exclude = f.get("exclude") or []
    if exclude:
        if not c["allergensKnown"]:
            return False
        if any(a["code"] in exclude for a in c["allergens"]):
            return False
    q = normalize(f.get("q"))
    if q:
        hay = normalize(" ".join(filter(None, [dish["tr"]["name"], dish["en"]["name"]])))
        if q not in hay:
            return False
    return True


def refresh_nutrition_cache(con: sqlite3.Connection, dish_id: int | None = None) -> int:
    """dish_nutrition önbelleğini yeniden hesaplar (malzeme/gramaj değişince çağrılır)."""
    ings = load_ingredients(con)
    q = "SELECT * FROM dishes" + (" WHERE id = ?" if dish_id else "")
    n = 0
    for d in con.execute(q, (dish_id,) if dish_id else ()).fetchall():
        c = _dish_dict(con, d, ings)["calc"]
        ps = c["perServing"]
        con.execute(
            """INSERT INTO dish_nutrition(dish_id, energy_kcal, protein_g, carb_g, fat_g, fiber_g, salt_g,
                                          missing_count, sources, is_estimate, computed_at)
               VALUES (?,?,?,?,?,?,?,?,?,1, strftime('%Y-%m-%dT%H:%M:%fZ','now'))
               ON CONFLICT(dish_id) DO UPDATE SET
                 energy_kcal=excluded.energy_kcal, protein_g=excluded.protein_g, carb_g=excluded.carb_g,
                 fat_g=excluded.fat_g, fiber_g=excluded.fiber_g, salt_g=excluded.salt_g,
                 missing_count=excluded.missing_count, sources=excluded.sources, computed_at=excluded.computed_at""",
            (d["id"], ps["kcal"], ps["protein"], ps["carb"], ps["fat"], ps["fiber"], ps["salt"],
             len(c["missingIngredients"]) + (0 if c["portionRows"] else 1), json.dumps(c["sources"])),
        )
        n += 1
    return n
