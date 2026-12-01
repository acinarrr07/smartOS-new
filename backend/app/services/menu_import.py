"""Menü PDF'ini içe aktarma boru hattı (manuel yükleme ve OBS senkronu aynı yolu kullanır).

  PDF baytları → SHA-256 (aynı dosya tekrar işlenmez) → data/menus/ altına kayıt
  → pdf_menu.parse_pdf → menus + menu_items → matching.match_or_create → besin önbelleği
  → ayrıştırma eksiksizse 'published', değilse 'needs_review'
"""
from __future__ import annotations

import hashlib
import json
import sqlite3
from dataclasses import dataclass, field
from pathlib import Path

from . import catalog, matching
from .pdf_menu import ParseError, parse_pdf
from .textnorm import normalize
from ..db.database import audit


@dataclass
class ImportResult:
    status: str                      # imported | duplicate | failed
    menu_id: int | None = None
    menu_status: str | None = None   # published | needs_review
    week_start: str | None = None
    week_end: str | None = None
    items: int = 0
    matched: int = 0
    new_dishes: list[str] = field(default_factory=list)
    suggestions: dict[str, str] = field(default_factory=dict)   # yeni yemek → örnek veride benzeri
    warnings: list[str] = field(default_factory=list)
    error: str | None = None
    error_code: str | None = None


def import_pdf(con: sqlite3.Connection, data: bytes, *, menus_dir: Path, source: str, title: str | None = None,
               obs_menu_id: int | None = None, obs_updated_at: str | None = None, actor: str = "system") -> ImportResult:
    if source not in ("obs", "manual_upload"):
        raise ValueError("source")
    sha = hashlib.sha256(data).hexdigest()

    dup = con.execute("SELECT id, status, week_start, week_end FROM menus WHERE file_sha256 = ?", (sha,)).fetchone()
    if dup:
        return ImportResult("duplicate", dup["id"], dup["status"], dup["week_start"], dup["week_end"])

    try:
        parsed = parse_pdf(data)
    except ParseError as e:
        audit(con, actor, "menu.import_failed", detail=json.dumps({"code": e.code, "sha": sha[:12]}))
        return ImportResult("failed", error=str(e), error_code=e.code)

    menus_dir.mkdir(parents=True, exist_ok=True)
    fname = f"{parsed.week_start.isoformat()}_{sha[:10]}.pdf"
    (menus_dir / fname).write_bytes(data)

    status = "published" if parsed.complete else "needs_review"
    cur = con.execute(
        """INSERT INTO menus(obs_menu_id, title, week_start, week_end, source, file_path, file_sha256, obs_updated_at,
                             parse_method, status, published_at)
           VALUES (?,?,?,?,?,?,?,?,?,?, CASE WHEN ? = 'published' THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') END)""",
        (obs_menu_id, title or f"Haftalık Menü {parsed.week_start:%d.%m}–{parsed.week_end:%d.%m.%Y}",
         parsed.week_start.isoformat(), parsed.week_end.isoformat(), source, f"menus/{fname}", sha, obs_updated_at,
         parsed.method, status, status))
    menu_id = cur.lastrowid

    res = ImportResult("imported", menu_id, status, parsed.week_start.isoformat(), parsed.week_end.isoformat(),
                       warnings=list(parsed.warnings))
    touched: set[int] = set()
    for day in parsed.days:
        for it in day.items:
            m = matching.match_or_create(con, it.raw_text, it.position)
            con.execute(
                """INSERT INTO menu_items(menu_id, serve_date, meal, position, raw_text, norm_text, dish_id,
                                          match_status, suggested_dish_id, parse_confidence)
                   VALUES (?,?, 'lunch', ?,?,?,?,?,?,?)""",
                (menu_id, day.date.isoformat(), it.position, it.raw_text, normalize(it.raw_text), m.dish_id,
                 m.status, m.suggested_dish_id, 1.0 if parsed.method == "table" else 0.8))
            res.items += 1
            if m.status == "exact":
                res.matched += 1
            if m.created:
                res.new_dishes.append(it.raw_text)
                if m.suggested_dish_id:
                    s = con.execute("SELECT name_tr FROM dishes WHERE id = ?", (m.suggested_dish_id,)).fetchone()
                    res.suggestions[it.raw_text] = s["name_tr"]
            touched.add(m.dish_id)
    for did in touched:
        catalog.refresh_nutrition_cache(con, did)

    audit(con, actor, "menu.import", "menus", menu_id, json.dumps(
        {"source": source, "status": status, "items": res.items, "new_dishes": len(res.new_dishes),
         "warnings": parsed.warnings}, ensure_ascii=False))
    return res
