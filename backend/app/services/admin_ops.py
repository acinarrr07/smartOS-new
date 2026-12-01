"""Yönetici işlemleri: yemek/malzeme kaydetme, birleştirme, örnek veriden doldurma, fotoğraf, menü düzeltme."""
from __future__ import annotations

import difflib
import secrets
import sqlite3
from pathlib import Path
from typing import Any

from . import catalog, matching
from .textnorm import normalize, slugify

DISH_FIELDS = ("name_tr", "name_en", "category", "description_tr", "description_en", "portion_g", "recipe_servings",
               "prep_min", "cook_min", "gluten_cross_contact_verified")


class OpError(Exception):
    def __init__(self, status: int, message: str, detail: Any = None):
        super().__init__(message)
        self.status, self.detail = status, detail


# ---------------- Malzemeler ----------------
def ingredient_rows(con: sqlite3.Connection) -> list[dict]:
    ings = catalog.load_ingredients(con)
    used = dict(con.execute("SELECT ingredient_id, COUNT(DISTINCT dish_id) FROM dish_ingredients GROUP BY ingredient_id").fetchall())
    meta = {r["ingredient_id"]: r for r in con.execute("SELECT ingredient_id, source_ref, note FROM ingredient_nutrients")}
    out = []
    for iid, i in sorted(ings.items(), key=lambda kv: kv[1].tr.lower()):
        m = meta.get(iid)
        out.append({"id": iid, "tr": i.tr, "en": i.en, "diet": i.diet, "gluten": i.gluten, "allergens": i.allergens,
                    "n": i.n, "source": i.source, "source_ref": m["source_ref"] if m else None,
                    "note": m["note"] if m else None, "usedBy": used.get(iid, 0)})
    return out


def save_ingredient(con: sqlite3.Connection, iid: int | None, p: dict) -> int:
    dup = con.execute("SELECT id FROM ingredients WHERE name_tr = ? AND id IS NOT ?", (p["name_tr"], iid)).fetchone()
    if dup:
        raise OpError(409, f"'{p['name_tr']}' adlı malzeme zaten var")
    if iid is None:
        iid = con.execute("INSERT INTO ingredients(name_tr, name_en, diet_class, gluten) VALUES (?,?,?,?)",
                          (p["name_tr"], p["name_en"], p["diet_class"], p["gluten"])).lastrowid
    else:
        if not con.execute("SELECT 1 FROM ingredients WHERE id = ?", (iid,)).fetchone():
            raise OpError(404, "Malzeme bulunamadı")
        con.execute("""UPDATE ingredients SET name_tr=?, name_en=?, diet_class=?, gluten=?,
                       updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?""",
                    (p["name_tr"], p["name_en"], p["diet_class"], p["gluten"], iid))
    n = p.get("nutrients")
    if n:
        con.execute(
            """INSERT INTO ingredient_nutrients(ingredient_id, energy_kcal, protein_g, carb_g, fat_g, fiber_g, salt_g,
                                                source, source_ref, note, updated_at)
               VALUES (?,?,?,?,?,?,?,?,?,?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))
               ON CONFLICT(ingredient_id) DO UPDATE SET energy_kcal=excluded.energy_kcal, protein_g=excluded.protein_g,
                 carb_g=excluded.carb_g, fat_g=excluded.fat_g, fiber_g=excluded.fiber_g, salt_g=excluded.salt_g,
                 source=excluded.source, source_ref=excluded.source_ref, note=excluded.note, updated_at=excluded.updated_at""",
            (iid, n["energy_kcal"], n["protein_g"], n["carb_g"], n["fat_g"], n["fiber_g"], n["salt_g"],
             n["source"], n.get("source_ref"), n.get("note")))
    else:
        con.execute("DELETE FROM ingredient_nutrients WHERE ingredient_id = ?", (iid,))
    con.execute("DELETE FROM ingredient_allergens WHERE ingredient_id = ?", (iid,))
    for a in p.get("allergens", []):
        con.execute("INSERT INTO ingredient_allergens(ingredient_id, allergen_code, level) VALUES (?,?,?)",
                    (iid, a["code"], a["level"]))
    # Bu malzemeyi kullanan yemeklerin besin değerleri yeniden hesaplanır
    for (did,) in con.execute("SELECT DISTINCT dish_id FROM dish_ingredients WHERE ingredient_id = ?", (iid,)).fetchall():
        catalog.refresh_nutrition_cache(con, did)
    return iid


def delete_ingredient(con: sqlite3.Connection, iid: int) -> None:
    n = con.execute("SELECT COUNT(*) FROM dish_ingredients WHERE ingredient_id = ?", (iid,)).fetchone()[0]
    if n:
        raise OpError(409, f"Bu malzeme {n} yemekte kullanılıyor; önce yemeklerden çıkarın")
    if not con.execute("DELETE FROM ingredients WHERE id = ?", (iid,)).rowcount:
        raise OpError(404, "Malzeme bulunamadı")


# ---------------- Yemekler ----------------
def dish_admin_row(con: sqlite3.Connection, d: dict) -> dict:
    used = con.execute("SELECT COUNT(*), MAX(serve_date) FROM menu_items WHERE dish_id = ?", (d["id"],)).fetchone()
    return {"id": d["id"], "slug": d["slug"], "name_tr": d["tr"]["name"], "name_en": d["en"]["name"],
            "category": d["category"], "status": d["status"], "isSample": d["isSample"],
            "kcal": d["calc"]["perServing"]["kcal"], "missing": d["calc"]["missingFields"],
            "menuCount": used[0], "lastServed": used[1]}


def list_admin_dishes(con: sqlite3.Connection) -> list[dict]:
    return [dish_admin_row(con, d) for d in catalog.list_dishes(con, include_archived=True)]


def dish_detail(con: sqlite3.Connection, did: int) -> dict:
    row = con.execute("SELECT * FROM dishes WHERE id = ?", (did,)).fetchone()
    if not row:
        raise OpError(404, "Yemek bulunamadı")
    full = catalog.get_dishes_by_ids(con, {did})[did]
    return {
        "dish": {k: row[k] for k in ("id", "slug", "status", "is_sample", *DISH_FIELDS)},
        "ingredients": [dict(r) for r in con.execute(
            "SELECT ingredient_id, amount_g FROM dish_ingredients WHERE dish_id = ? ORDER BY position, id", (did,))],
        "steps": [dict(r) for r in con.execute(
            """SELECT phase, text_tr, text_en, temperature_c, duration_min FROM recipe_steps
               WHERE dish_id = ? ORDER BY step_no""", (did,))],
        "overrides": [dict(r) for r in con.execute(
            "SELECT allergen_code AS code, level, note FROM dish_allergen_overrides WHERE dish_id = ?", (did,))],
        "photos": [dict(r) for r in con.execute(
            """SELECT id, file_name, taken_at, source, credit, ai_enhanced, enhancement_note, is_primary, uploaded_at
               FROM dish_photos WHERE dish_id = ? ORDER BY is_primary DESC, id DESC""", (did,))],
        "aliases": [r[0] for r in con.execute("SELECT alias_raw FROM dish_aliases WHERE dish_id = ? ORDER BY id", (did,))],
        "menus": [dict(r) for r in con.execute(
            "SELECT menu_id, serve_date, raw_text FROM menu_items WHERE dish_id = ? ORDER BY serve_date DESC LIMIT 20", (did,))],
        "calc": full["calc"],
    }


def save_dish(con: sqlite3.Connection, did: int | None, p: dict) -> int:
    for ing in p["ingredients"]:
        if not con.execute("SELECT 1 FROM ingredients WHERE id = ?", (ing["ingredient_id"],)).fetchone():
            raise OpError(422, f"Malzeme #{ing['ingredient_id']} yok")
    ids = [i["ingredient_id"] for i in p["ingredients"]]
    if len(ids) != len(set(ids)):
        raise OpError(422, "Aynı malzeme iki kez eklenmiş")

    vals = [p[f] for f in DISH_FIELDS]
    if did is None:
        slug = _unique_slug(con, slugify(p["name_tr"]))
        did = con.execute(
            f"INSERT INTO dishes(slug, status, is_sample, {', '.join(DISH_FIELDS)}) VALUES (?, 'incomplete', 0, {', '.join('?' * len(vals))})",
            (slug, *vals)).lastrowid
        con.execute("INSERT OR IGNORE INTO dish_aliases(dish_id, alias_raw, alias_norm, source) VALUES (?,?,?,'admin')",
                    (did, p["name_tr"], normalize(p["name_tr"])))
    else:
        if not con.execute("SELECT 1 FROM dishes WHERE id = ?", (did,)).fetchone():
            raise OpError(404, "Yemek bulunamadı")
        con.execute(f"UPDATE dishes SET {', '.join(f + '=?' for f in DISH_FIELDS)}, "
                    "updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?", (*vals, did))

    con.execute("DELETE FROM dish_ingredients WHERE dish_id = ?", (did,))
    for pos, i in enumerate(p["ingredients"]):
        con.execute("INSERT INTO dish_ingredients(dish_id, ingredient_id, amount_g, position) VALUES (?,?,?,?)",
                    (did, i["ingredient_id"], i["amount_g"], pos))
    con.execute("DELETE FROM recipe_steps WHERE dish_id = ?", (did,))
    for no, s in enumerate(p["steps"], start=1):
        con.execute("""INSERT INTO recipe_steps(dish_id, step_no, phase, text_tr, text_en, temperature_c, duration_min)
                       VALUES (?,?,?,?,?,?,?)""",
                    (did, no, s["phase"], s["text_tr"], s.get("text_en"), s.get("temperature_c"), s.get("duration_min")))
    con.execute("DELETE FROM dish_allergen_overrides WHERE dish_id = ?", (did,))
    for o in p["overrides"]:
        con.execute("INSERT INTO dish_allergen_overrides(dish_id, allergen_code, level, note) VALUES (?,?,?,?)",
                    (did, o["code"], o["level"], o.get("note")))

    catalog.refresh_nutrition_cache(con, did)
    set_status(con, did, p["status"])
    return did


def approval_problems(con: sqlite3.Connection, did: int) -> list[str]:
    c = catalog.get_dishes_by_ids(con, {did})[did]["calc"]
    probs = []
    if "ingredients" in c["missingFields"]:
        probs.append("Malzeme listesi boş")
    if "recipe" in c["missingFields"]:
        probs.append("Tarif adımı yok")
    if not c["complete"]:
        probs.append("Bazı malzemelerin besin değeri veya gramajı eksik")
    if "translation" in c["missingFields"]:
        probs.append("İngilizce ad eksik")
    return probs


def set_status(con: sqlite3.Connection, did: int, status: str) -> None:
    if status == "approved":
        probs = approval_problems(con, did)
        if probs:
            raise OpError(422, "Yemek onaylanamaz: " + "; ".join(probs), probs)
    con.execute("UPDATE dishes SET status=?, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?", (status, did))


def delete_dish(con: sqlite3.Connection, did: int, photos_dir: Path) -> str:
    row = con.execute("SELECT id FROM dishes WHERE id = ?", (did,)).fetchone()
    if not row:
        raise OpError(404, "Yemek bulunamadı")
    if con.execute("SELECT 1 FROM menu_items WHERE dish_id = ? LIMIT 1", (did,)).fetchone():
        con.execute("UPDATE dishes SET status='archived' WHERE id = ?", (did,))
        return "archived"  # geçmiş menülerde kullanıldığı için silinmez, arşivlenir
    for (fname,) in con.execute("SELECT file_name FROM dish_photos WHERE dish_id = ?", (did,)).fetchall():
        (photos_dir / fname).unlink(missing_ok=True)
    con.execute("DELETE FROM dishes WHERE id = ?", (did,))
    return "deleted"


def _unique_slug(con, base):
    return matching._unique_slug(con, base)


def merge_dish(con: sqlite3.Connection, src: int, target: int) -> None:
    """Yanlışlıkla ayrı açılmış yemeği (src) doğru kayda (target) taşır: menü kalemleri ve takma adlar."""
    if src == target:
        raise OpError(422, "Aynı yemek")
    s = con.execute("SELECT is_sample FROM dishes WHERE id = ?", (src,)).fetchone()
    t = con.execute("SELECT is_sample, status FROM dishes WHERE id = ?", (target,)).fetchone()
    if not s or not t:
        raise OpError(404, "Yemek bulunamadı")
    if s["is_sample"] or t["is_sample"]:
        raise OpError(422, "Örnek yemekler birleştirilemez; 'örnek veriden doldur' kullanın")
    con.execute("UPDATE menu_items SET dish_id = ?, match_status = 'confirmed' WHERE dish_id = ?", (target, src))
    con.execute("UPDATE dish_aliases SET dish_id = ?, source = 'admin' WHERE dish_id = ?", (target, src))
    con.execute("DELETE FROM dishes WHERE id = ?", (src,))
    catalog.refresh_nutrition_cache(con, target)


def adopt_from_sample(con: sqlite3.Connection, did: int, sample_id: int, overwrite: bool = False) -> None:
    """Örnek veri kaydındaki açıklama, malzeme, tarif ve alerjen eklerini gerçek yemeğe kopyalar.
    Besin kaynakları 'sample_unverified' olarak kalır ve sayfada öyle görünür; durum 'review' olur."""
    d = con.execute("SELECT * FROM dishes WHERE id = ? AND is_sample = 0", (did,)).fetchone()
    s = con.execute("SELECT * FROM dishes WHERE id = ? AND is_sample = 1", (sample_id,)).fetchone()
    if not d or not s:
        raise OpError(404, "Yemek veya örnek kayıt bulunamadı")
    has = con.execute("SELECT 1 FROM dish_ingredients WHERE dish_id = ? LIMIT 1", (did,)).fetchone()
    if has and not overwrite:
        raise OpError(409, "Yemeğin zaten malzemeleri var; üzerine yazmak için onay gerekir")
    con.execute("""UPDATE dishes SET name_en = COALESCE(name_en, ?), description_tr = ?, description_en = ?,
                   category = ?, portion_g = ?, recipe_servings = ?, prep_min = ?, cook_min = ?, status = 'review',
                   recipe_is_estimate = 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?""",
                (s["name_en"], s["description_tr"], s["description_en"], s["category"], s["portion_g"],
                 s["recipe_servings"], s["prep_min"], s["cook_min"], did))
    for tbl, cols in (("dish_ingredients", "ingredient_id, amount_g, position"),
                      ("recipe_steps", "step_no, phase, text_tr, text_en, temperature_c, duration_min"),
                      ("dish_allergen_overrides", "allergen_code, level, note")):
        con.execute(f"DELETE FROM {tbl} WHERE dish_id = ?", (did,))
        con.execute(f"INSERT INTO {tbl}(dish_id, {cols}) SELECT ?, {cols} FROM {tbl} WHERE dish_id = ?", (did, sample_id))
    catalog.refresh_nutrition_cache(con, did)


def suggestions_for(con: sqlite3.Connection, did: int) -> dict:
    """Olası kopya (gerçek) yemekler ve örnek veride benzerler — yalnızca öneri; işlem yönetici onayıyla yapılır."""
    me = con.execute("SELECT name_tr FROM dishes WHERE id = ?", (did,)).fetchone()
    if not me:
        return {"duplicates": [], "samples": []}
    key = matching.canonical(me["name_tr"])

    def score(other: str) -> float:
        return difflib.SequenceMatcher(None, key, matching.canonical(other)).ratio()

    dups, samples = [], []
    for r in con.execute("SELECT id, name_tr, is_sample, status FROM dishes WHERE id <> ? AND status <> 'archived'", (did,)):
        sc = score(r["name_tr"])
        if sc >= 0.8:
            (samples if r["is_sample"] else dups).append({"id": r["id"], "name": r["name_tr"], "score": round(sc, 2),
                                                          "status": r["status"]})
    for lst in (dups, samples):
        lst.sort(key=lambda x: -x["score"])
    return {"duplicates": dups[:5], "samples": samples[:5]}


# ---------------- Fotoğraflar ----------------
def image_ext(data: bytes) -> str | None:
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return None


def add_photo(con: sqlite3.Connection, did: int, data: bytes, photos_dir: Path, meta: dict) -> int:
    if not con.execute("SELECT 1 FROM dishes WHERE id = ?", (did,)).fetchone():
        raise OpError(404, "Yemek bulunamadı")
    ext = image_ext(data)
    if not ext:
        raise OpError(415, "Yalnızca JPEG, PNG veya WebP yüklenebilir")
    photos_dir.mkdir(parents=True, exist_ok=True)
    fname = f"{did}-{secrets.token_hex(6)}.{ext}"
    (photos_dir / fname).write_bytes(data)
    first = not con.execute("SELECT 1 FROM dish_photos WHERE dish_id = ? AND is_primary = 1", (did,)).fetchone()
    # Gerçek yemekhane fotoğrafı, temsilî görselin önüne geçer
    make_primary = first or (meta["source"] == "cafeteria" and con.execute(
        "SELECT 1 FROM dish_photos WHERE dish_id = ? AND is_primary = 1 AND source = 'representative'", (did,)).fetchone())
    if make_primary:
        con.execute("UPDATE dish_photos SET is_primary = 0 WHERE dish_id = ?", (did,))
    pid = con.execute(
        """INSERT INTO dish_photos(dish_id, file_name, taken_at, source, credit, ai_enhanced, enhancement_note, is_primary)
           VALUES (?,?,?,?,?,?,?,?)""",
        (did, fname, meta.get("taken_at"), meta["source"], meta.get("credit"), int(bool(meta.get("ai_enhanced"))),
         meta.get("enhancement_note"), 1 if make_primary else 0)).lastrowid
    return pid


def set_primary_photo(con: sqlite3.Connection, pid: int) -> None:
    r = con.execute("SELECT dish_id FROM dish_photos WHERE id = ?", (pid,)).fetchone()
    if not r:
        raise OpError(404, "Fotoğraf bulunamadı")
    con.execute("UPDATE dish_photos SET is_primary = 0 WHERE dish_id = ?", (r["dish_id"],))
    con.execute("UPDATE dish_photos SET is_primary = 1 WHERE id = ?", (pid,))


def delete_photo(con: sqlite3.Connection, pid: int, photos_dir: Path) -> None:
    r = con.execute("SELECT dish_id, file_name, is_primary FROM dish_photos WHERE id = ?", (pid,)).fetchone()
    if not r:
        raise OpError(404, "Fotoğraf bulunamadı")
    con.execute("DELETE FROM dish_photos WHERE id = ?", (pid,))
    (photos_dir / r["file_name"]).unlink(missing_ok=True)
    if r["is_primary"]:
        nxt = con.execute("""SELECT id FROM dish_photos WHERE dish_id = ?
                             ORDER BY source = 'cafeteria' DESC, id DESC LIMIT 1""", (r["dish_id"],)).fetchone()
        if nxt:
            con.execute("UPDATE dish_photos SET is_primary = 1 WHERE id = ?", (nxt["id"],))


# ---------------- Menüler ----------------
def menu_list(con: sqlite3.Connection) -> list[dict]:
    return [dict(r) for r in con.execute(
        """SELECT m.id, m.title, m.week_start, m.week_end, m.source, m.status, m.parse_method, m.fetched_at,
                  m.obs_menu_id,
                  (SELECT COUNT(*) FROM menu_items i WHERE i.menu_id = m.id) AS items,
                  (SELECT COUNT(*) FROM menu_items i JOIN dishes d ON d.id = i.dish_id
                    WHERE i.menu_id = m.id AND d.status IN ('incomplete','review')) AS incomplete
             FROM menus m ORDER BY m.week_start DESC, m.id DESC""")]


def menu_detail(con: sqlite3.Connection, mid: int) -> dict:
    m = con.execute("SELECT * FROM menus WHERE id = ?", (mid,)).fetchone()
    if not m:
        raise OpError(404, "Menü bulunamadı")
    items = [dict(r) for r in con.execute(
        """SELECT i.id, i.serve_date, i.position, i.raw_text, i.match_status, i.dish_id, i.suggested_dish_id,
                  d.name_tr AS dish_name, d.status AS dish_status, d.slug AS dish_slug, s.name_tr AS suggested_name
             FROM menu_items i LEFT JOIN dishes d ON d.id = i.dish_id LEFT JOIN dishes s ON s.id = i.suggested_dish_id
            WHERE i.menu_id = ? ORDER BY i.serve_date, i.position""", (mid,))]
    return {"menu": {k: m[k] for k in m.keys() if k != "file_sha256"}, "items": items}


def reassign_item(con: sqlite3.Connection, item_id: int, dish_id: int) -> None:
    it = con.execute("SELECT raw_text, dish_id FROM menu_items WHERE id = ?", (item_id,)).fetchone()
    d = con.execute("SELECT is_sample FROM dishes WHERE id = ?", (dish_id,)).fetchone()
    if not it or not d:
        raise OpError(404, "Menü kalemi veya yemek bulunamadı")
    if d["is_sample"]:
        raise OpError(422, "Gerçek menü örnek yemeğe bağlanamaz")
    con.execute("UPDATE menu_items SET dish_id = ?, match_status = 'confirmed' WHERE id = ?", (dish_id, item_id))
    # Yönetici onayı: bu yazılış bundan sonra hep bu yemeğe gitsin
    con.execute("""INSERT INTO dish_aliases(dish_id, alias_raw, alias_norm, source) VALUES (?,?,?,'admin')
                   ON CONFLICT(alias_norm) DO UPDATE SET dish_id = excluded.dish_id, source = 'admin'""",
                (dish_id, it["raw_text"], normalize(it["raw_text"])))
