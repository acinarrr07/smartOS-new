"""Anket sonuçlarının özetlenmesi ve dışa aktarımı (CLI ve yönetici paneli ortak kullanır)."""
from __future__ import annotations

import csv
import io
import sqlite3
import statistics

QUESTIONS = [
    ("q_ease_of_use", "Uygulamayı kullanmak kolaydı", "The app was easy to use"),
    ("q_find_daily_menu", "Günün menüsünü kolayca bulabildim", "I could easily find today's menu"),
    ("q_dish_details", "Yemek detayları anlaşılırdı", "Dish details were clear"),
    ("q_nutrition_clarity", "Besin değerleri yeterince açıktı", "Nutrition information was clear"),
    ("q_diet_filters", "Diyet filtreleri kullanışlıydı", "Diet filters were useful"),
    ("q_photos", "Fotoğraflar yeterliydi", "Photos were sufficient"),
    ("q_allergen_clarity", "Alerjen bilgileri anlaşılırdı", "Allergen information was clear"),
    ("q_speed", "Uygulama hızlı çalıştı", "The app was fast"),
    ("q_overall", "Genel olarak memnun kaldım", "Overall satisfaction"),
]
EXPORT_COLS = ["id", "submitted_at", "lang", "source", *[q for q, _, _ in QUESTIONS], "comment"]


def summary(con: sqlite3.Connection) -> dict:
    rows = con.execute("SELECT * FROM feedback_responses ORDER BY id").fetchall()
    by_source: dict[str, int] = {}
    for r in rows:
        by_source[r["source"]] = by_source.get(r["source"], 0) + 1
    questions = []
    for key, tr, en in QUESTIONS:
        vals = [r[key] for r in rows if r[key] is not None]
        questions.append({
            "key": key, "tr": tr, "en": en, "n": len(vals),
            "mean": round(statistics.mean(vals), 2) if vals else None,
            "median": statistics.median(vals) if vals else None,
            "dist": [sum(1 for v in vals if v == k) for k in range(1, 6)],
        })
    comments = [{"id": r["id"], "submitted_at": r["submitted_at"], "lang": r["lang"], "comment": r["comment"]}
                for r in rows if r["comment"]]
    return {"total": len(rows), "bySource": by_source, "questions": questions, "comments": comments}


def export_csv(con: sqlite3.Connection) -> str:
    rows = con.execute(f"SELECT {', '.join(EXPORT_COLS)} FROM feedback_responses ORDER BY id").fetchall()
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(EXPORT_COLS)
    w.writerows([tuple(r) for r in rows])
    return "﻿" + buf.getvalue()
