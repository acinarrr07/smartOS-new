"""Menü sorguları: güncel menünün seçimi ve örnek menünün haftaya uyarlanması."""
from __future__ import annotations

import sqlite3
from datetime import date, timedelta
from typing import Any

from . import catalog


def anchor_monday(today: date) -> date:
    """Hafta içiyse bu haftanın Pazartesi'si, hafta sonuysa gelecek haftanınki."""
    wd = today.weekday()  # 0 Pazartesi … 6 Pazar
    return today + timedelta(days=(7 - wd) if wd >= 5 else -wd)


def select_current_menu(con: sqlite3.Connection, today: date) -> tuple[sqlite3.Row | None, bool]:
    """(menü, eski_mi). Öncelik: bugünü kapsayan → en yakın gelecek → en son geçmiş (eski olarak işaretli).

    Yayımlanmış en az bir gerçek menü (OBS / manuel yükleme) varsa örnek menüler hiç dikkate alınmaz:
    gerçek ama eski bir menü, güncelmiş gibi görünen örnek menüden önceliklidir.
    """
    t = today.isoformat()
    has_real = con.execute("SELECT 1 FROM menus WHERE status = 'published' AND source <> 'sample' LIMIT 1").fetchone()
    base = "SELECT * FROM menus WHERE status = 'published'" + (" AND source <> 'sample'" if has_real else "")
    row = con.execute(base + " AND week_start <= ? AND week_end >= ? ORDER BY week_start DESC, id DESC LIMIT 1",
                      (t, t)).fetchone()
    if row:
        return row, False
    # Hafta sonu: sonraki haftanın menüsü yayımlandıysa onu göster
    row = con.execute(base + " AND week_start > ? ORDER BY week_start ASC LIMIT 1", (t,)).fetchone()
    if row:
        return row, False
    row = con.execute(base + " ORDER BY week_end DESC, id DESC LIMIT 1").fetchone()
    return row, row is not None


def menu_payload(con: sqlite3.Connection, menu: sqlite3.Row, stale: bool) -> dict[str, Any]:
    items = con.execute(
        """SELECT serve_date, meal, position, raw_text, dish_id, match_status
             FROM menu_items WHERE menu_id = ? AND meal = 'lunch' ORDER BY serve_date, position""",
        (menu["id"],)).fetchall()
    dishes = catalog.get_dishes_by_ids(con, {i["dish_id"] for i in items if i["dish_id"]})
    by_day: dict[str, list[dict[str, Any]]] = {}
    for i in items:
        by_day.setdefault(i["serve_date"], []).append({
            "position": i["position"],
            "rawText": i["raw_text"],
            "matchStatus": i["match_status"],
            "dish": dishes.get(i["dish_id"]),
        })
    # Pazartesi–Cuma günlerinin hepsi listede olsun (menüde olmayan gün boş liste)
    start = date.fromisoformat(menu["week_start"])
    days = []
    for k in range(5):
        d = (start + timedelta(days=k)).isoformat()
        days.append({"date": d, "items": by_day.get(d, [])})
    return {
        "id": menu["id"],
        "title": menu["title"],
        "source": menu["source"],
        "weekStart": menu["week_start"],
        "weekEnd": menu["week_end"],
        "stale": stale,
        "days": days,
    }


def follow_week(con: sqlite3.Connection, today: date) -> bool:
    """Örnek menüyü (source='sample') içinde bulunulan haftaya kaydırır. Gerçek menülere dokunmaz."""
    row = con.execute("SELECT id, week_start FROM menus WHERE source = 'sample' ORDER BY id DESC LIMIT 1").fetchone()
    if not row:
        return False
    new_start = anchor_monday(today)
    delta = (new_start - date.fromisoformat(row["week_start"])).days
    if delta == 0:
        return False
    con.execute("UPDATE menus SET week_start = date(week_start, ?), week_end = date(week_end, ?) WHERE id = ?",
                (f"{delta:+d} days", f"{delta:+d} days", row["id"]))
    # UNIQUE(menu_id, serve_date, meal, position) çakışmasını önlemek için önce geçici negatif konuma al
    con.execute("UPDATE menu_items SET position = -position WHERE menu_id = ?", (row["id"],))
    con.execute("UPDATE menu_items SET serve_date = date(serve_date, ?), position = -position WHERE menu_id = ?",
                (f"{delta:+d} days", row["id"]))
    return True
