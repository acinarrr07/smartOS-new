"""Menüdeki yemek adlarını yemek veri tabanıyla eşleştirme.

Güvenli eşleşme kuralları (yanlış eşleşme riskini düşük tutmak için):
  1. exact    : normalize edilmiş ad, bir yemeğin takma adıyla (dish_aliases) birebir aynı
  2. exact    : Türkçe tamlama eki farkı dışında aynı ("Domates Çorba" = "Domates Çorbası",
                "Et Yahni" = "Et Yahnisi"). Kelime sayısı ve kökler birebir aynı olmalı.
  3. new_dish : eşleşme yoksa yeni yemek kaydı 'incomplete' (eksik veri) olarak oluşturulur.

Örnek (is_sample=1) yemekler gerçek menülere bağlanmaz; yalnızca öneri (suggested_dish_id) olarak
kaydedilir. Böylece doğrulanmamış örnek bilgiler gerçek menüde gösterilmez.
Bulanık (benzer ad) eşleştirme ve yönetici onay kuyruğu Aşama 5'te eklenecektir.
"""
from __future__ import annotations

import re
import sqlite3
from dataclasses import dataclass

from .textnorm import normalize, slugify

# Tamlama / iyelik ekleri: çorbası→çorba, pilavı→pilav, yahnisi→yahni, tatlısı→tatlı.
# Genel bir ek silme kuralı yerine bilinen sözcük listesi kullanılır (ör. "Kuzu" yanlışlıkla "Kuz" olmasın).
_SUFFIX_STEMS = {"corbasi": "corba", "pilavi": "pilav", "yahnisi": "yahni", "tatlisi": "tatli",
                 "salatasi": "salata", "kebabi": "kebap", "kofte": "kofte", "koftesi": "kofte",
                 "boregi": "borek", "dolmasi": "dolma", "sarmasi": "sarma", "makarnasi": "makarna",
                 "turlusu": "turlu", "puresi": "pure", "sotesi": "sote", "kizartmasi": "kizartma",
                 "kavurmasi": "kavurma", "helvasi": "helva", "pudingi": "puding", "salcasi": "salca"}


def canonical(name: str) -> str:
    """Ek farklarını yok sayan karşılaştırma anahtarı. Yalnızca bilinen yemek sözcüklerinin eklerini kaldırır."""
    words = normalize(name).split()
    return " ".join(_SUFFIX_STEMS.get(w, w) for w in words)


CATEGORY_RULES = [
    (re.compile(r"\bcorba"), "soup"),
    (re.compile(r"\bsalata|\bcacik\b|\bmeze"), "salad"),
    (re.compile(r"tatli|puding|helva|kadayif|baklava|sutlac|kazandibi|kek\b|revani|meyve|portakal|elma|mandalina|muz\b|ayva|komposto"), "dessert"),
    (re.compile(r"\bayran\b|\bsu\b|komposto|limonata"), "drink"),
    (re.compile(r"\bekmek\b"), "bread"),
]
# PDF'teki satır sırasına göre varsayılan kategori (Kasım 2026 menü düzeni)
ROW_DEFAULT = {1: "soup", 2: "main", 3: "side", 4: "side", 5: "salad", 6: "dessert"}


def guess_category(raw: str, position: int) -> str:
    n = normalize(raw)
    for rx, cat in CATEGORY_RULES:
        if rx.search(n):
            return cat
    return ROW_DEFAULT.get(position, "other")


@dataclass
class MatchResult:
    dish_id: int
    status: str                 # exact | new_dish
    suggested_dish_id: int | None = None
    created: bool = False


def _unique_slug(con: sqlite3.Connection, base: str) -> str:
    slug, n = base or "yemek", 2
    while con.execute("SELECT 1 FROM dishes WHERE slug = ?", (slug,)).fetchone():
        slug, n = f"{base}-{n}", n + 1
    return slug


def match_or_create(con: sqlite3.Connection, raw_text: str, position: int) -> MatchResult:
    norm = normalize(raw_text)
    canon = canonical(raw_text)

    # 1) Takma ad birebir (yalnızca gerçek yemekler)
    row = con.execute(
        """SELECT d.id FROM dish_aliases a JOIN dishes d ON d.id = a.dish_id
            WHERE a.alias_norm = ? AND d.is_sample = 0 AND d.status <> 'archived'""", (norm,)).fetchone()
    if row:
        return MatchResult(row["id"], "exact")

    # 2) Ek farkı dışında aynı ad
    real = con.execute(
        """SELECT d.id, a.alias_raw FROM dish_aliases a JOIN dishes d ON d.id = a.dish_id
            WHERE d.is_sample = 0 AND d.status <> 'archived'""").fetchall()
    for r in real:
        if canonical(r["alias_raw"]) == canon:
            con.execute("INSERT OR IGNORE INTO dish_aliases(dish_id, alias_raw, alias_norm, source) VALUES (?,?,?,'auto_exact')",
                        (r["id"], raw_text, norm))
            return MatchResult(r["id"], "exact")

    # Örnek veride karşılığı varsa yalnızca öneri olarak not et
    suggested = None
    for r in con.execute("""SELECT d.id, d.name_tr FROM dishes d WHERE d.is_sample = 1""").fetchall():
        if canonical(r["name_tr"]) == canon:
            suggested = r["id"]
            break

    # 3) Yeni yemek: eksik veri olarak oluştur
    cur = con.execute(
        "INSERT INTO dishes(slug, name_tr, category, status, is_sample) VALUES (?,?,?, 'incomplete', 0)",
        (_unique_slug(con, slugify(raw_text)), raw_text, guess_category(raw_text, position)))
    con.execute("INSERT INTO dish_aliases(dish_id, alias_raw, alias_norm, source) VALUES (?,?,?,'auto_exact')",
                (cur.lastrowid, raw_text, norm))
    return MatchResult(cur.lastrowid, "new_dish", suggested_dish_id=suggested, created=True)
