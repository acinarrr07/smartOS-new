"""SQLite bağlantısı, şema kurulumu ve yedekleme."""
from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from typing import Iterator

SCHEMA_PATH = Path(__file__).with_name("schema.sql")


def connect(db_path: Path) -> sqlite3.Connection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(db_path, timeout=10, check_same_thread=False)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    con.execute("PRAGMA busy_timeout = 5000")
    return con


@contextmanager
def session(db_path: Path) -> Iterator[sqlite3.Connection]:
    """İstek başına bağlantı; hata olursa geri alır."""
    con = connect(db_path)
    try:
        yield con
        con.commit()
    except Exception:
        con.rollback()
        raise
    finally:
        con.close()


def init_db(db_path: Path) -> None:
    """Şemayı uygular (idempotent: CREATE ... IF NOT EXISTS)."""
    con = connect(db_path)
    try:
        con.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))
        # Geçiş (v0.4): örnek yemeklere eski sürümde yazılan takma adlar gerçek yemek adlarını kapatıyordu
        con.execute("DELETE FROM dish_aliases WHERE source = 'seed'")
        con.commit()
    finally:
        con.close()


def backup(db_path: Path, backup_dir: Path) -> Path:
    """Çalışan veri tabanının tutarlı bir kopyasını alır (SQLite online backup API)."""
    backup_dir.mkdir(parents=True, exist_ok=True)
    target = backup_dir / f"smg-{datetime.now():%Y%m%d-%H%M%S}.db"
    src = connect(db_path)
    dst = sqlite3.connect(target)
    try:
        src.backup(dst)
    finally:
        dst.close()
        src.close()
    return target


def audit(con: sqlite3.Connection, actor: str, action: str, entity: str | None = None,
          entity_id: int | None = None, detail: str | None = None) -> None:
    con.execute(
        "INSERT INTO audit_log(actor, action, entity, entity_id, detail) VALUES (?,?,?,?,?)",
        (actor, action, entity, entity_id, detail),
    )
