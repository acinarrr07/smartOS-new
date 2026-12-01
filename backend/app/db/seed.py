"""Örnek veriyi (seed/sample_data.json) veri tabanına yükler.

Kaynak: frontend/js/data/sample-data.js'in JSON dışa aktarımı. Tüm kayıtlar is_sample=1,
besin kaynağı 'sample_unverified', menü kaynağı 'sample' olarak işaretlenir.
"""
from __future__ import annotations

import json
import sqlite3
from datetime import date, timedelta
from pathlib import Path

from ..services import catalog
from ..services.menus import anchor_monday
from ..services.textnorm import normalize
from .database import audit

SAMPLE_PATH = Path(__file__).parent / "seed" / "sample_data.json"


def has_sample(con: sqlite3.Connection) -> bool:
    return con.execute("SELECT 1 FROM dishes WHERE is_sample = 1 LIMIT 1").fetchone() is not None


def remove_sample(con: sqlite3.Connection) -> None:
    con.execute("DELETE FROM menus WHERE source = 'sample'")
    con.execute("DELETE FROM dishes WHERE is_sample = 1")
    # Artık hiçbir yemekte kullanılmayan örnek malzemeler
    con.execute("""DELETE FROM ingredients WHERE id IN (
                     SELECT ingredient_id FROM ingredient_nutrients WHERE source = 'sample_unverified')
                   AND id NOT IN (SELECT ingredient_id FROM dish_ingredients)""")


def seed_sample(con: sqlite3.Connection, today: date, path: Path = SAMPLE_PATH) -> dict[str, int]:
    data = json.loads(path.read_text(encoding="utf-8"))
    remove_sample(con)

    ing_ids: dict[str, int] = {}
    for key, ing in data["ingredients"].items():
        existing = con.execute("SELECT id FROM ingredients WHERE name_tr = ?", (ing["tr"],)).fetchone()
        if existing:  # gerçek veri varsa üzerine yazma
            ing_ids[key] = existing["id"]
            continue
        cur = con.execute("INSERT INTO ingredients(name_tr, name_en, diet_class, gluten) VALUES (?,?,?,?)",
                          (ing["tr"], ing["en"], ing["diet"], ing["gluten"]))
        iid = cur.lastrowid
        ing_ids[key] = iid
        n = ing["n"]
        con.execute(
            """INSERT INTO ingredient_nutrients(ingredient_id, energy_kcal, protein_g, carb_g, fat_g, fiber_g, salt_g,
                                                source, note) VALUES (?,?,?,?,?,?,?, 'sample_unverified', ?)""",
            (iid, *n, "Örnek değer; TürKomp ile doğrulanmadı"))
        for a in ing["allergens"]:
            con.execute("INSERT INTO ingredient_allergens(ingredient_id, allergen_code, level) VALUES (?,?,?)",
                        (iid, a["code"], a["level"]))

    dish_ids: dict[str, int] = {}
    for d in data["dishes"]:
        cur = con.execute(
            """INSERT INTO dishes(slug, name_tr, name_en, category, description_tr, description_en, portion_g,
                                  recipe_servings, prep_min, cook_min, status, is_sample)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,1)""",
            (d["slug"], d["tr"]["name"], d["en"]["name"], d["category"], d["tr"]["desc"], d["en"]["desc"],
             d["portion_g"], d["servings"], d["prep"], d["cook"], d["status"]))
        did = cur.lastrowid
        dish_ids[d["slug"]] = did
        # Örnek yemeklere takma ad yazılmaz: gerçek menüler örnek yemeklere bağlanmamalı ve
        # gerçek bir yemeğin adını (alias_norm UNIQUE) kapatmamalıdır.
        for pos, (key, grams) in enumerate(d["ingredients"]):
            con.execute("INSERT INTO dish_ingredients(dish_id, ingredient_id, amount_g, position) VALUES (?,?,?,?)",
                        (did, ing_ids[key], grams, pos))
        for no, s in enumerate(d["steps"], start=1):
            con.execute(
                """INSERT INTO recipe_steps(dish_id, step_no, phase, text_tr, text_en, temperature_c, duration_min)
                   VALUES (?,?,?,?,?,?,?)""", (did, no, s["phase"], s["tr"], s["en"], s["temp"], s["min"]))
        for a in d.get("extraAllergens", []):
            con.execute("INSERT INTO dish_allergen_overrides(dish_id, allergen_code, level) VALUES (?,?,?)",
                        (did, a["code"], a["level"]))

    monday = anchor_monday(today)
    friday = monday + timedelta(days=4)
    cur = con.execute(
        """INSERT INTO menus(title, week_start, week_end, source, parse_method, status, published_at)
           VALUES (?,?,?, 'sample', 'manual', 'published', strftime('%Y-%m-%dT%H:%M:%fZ','now'))""",
        ("Örnek haftalık menü", monday.isoformat(), friday.isoformat()))
    menu_id = cur.lastrowid
    items = 0
    for k, slugs in enumerate(data["weekTemplate"]):
        day = (monday + timedelta(days=k)).isoformat()
        for pos, slug in enumerate(slugs, start=1):
            name = next(x["tr"]["name"] for x in data["dishes"] if x["slug"] == slug)
            con.execute(
                """INSERT INTO menu_items(menu_id, serve_date, meal, position, raw_text, norm_text, dish_id, match_status)
                   VALUES (?,?, 'lunch', ?,?,?,?, 'exact')""",
                (menu_id, day, pos, name, normalize(name), dish_ids[slug]))
            items += 1

    catalog.refresh_nutrition_cache(con)
    audit(con, "system", "seed.sample", "menus", menu_id,
          json.dumps({"dishes": len(dish_ids), "ingredients": len(ing_ids), "menu_items": items}))
    return {"ingredients": len(ing_ids), "dishes": len(dish_ids), "menu_items": items}
