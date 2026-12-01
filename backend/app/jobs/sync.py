"""OBS menü senkronu.

Her çalıştırma sync_runs tablosuna bir kayıt bırakır (başarılı / değişiklik yok / atlandı / hata).
OBS'ye ulaşılamazsa mevcut menüler gösterilmeye devam eder; hiçbir veri silinmez.
"""
from __future__ import annotations

import logging
from datetime import datetime
from typing import Callable
from zoneinfo import ZoneInfo

from ..config import Settings
from ..db.database import audit, session
from ..services.menu_import import import_pdf
from ..services.obs_client import OBSClient, OBSError

log = logging.getLogger("smg.sync")


def _finish(con, run_id: int, status: str, message: str, step: str | None = None, menu_id: int | None = None) -> dict:
    con.execute("""UPDATE sync_runs SET status=?, message=?, step=?, menu_id=?,
                   finished_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?""",
                (status, message, step, menu_id, run_id))
    log.info("OBS senkronu: %s — %s", status, message)
    return {"run_id": run_id, "status": status, "message": message, "step": step, "menu_id": menu_id}


def run_sync(settings: Settings, trigger: str = "manual",
             client_factory: Callable[[Settings], OBSClient] | None = None) -> dict:
    with session(settings.database_path) as con:
        run_id = con.execute("INSERT INTO sync_runs(trigger) VALUES (?)", (trigger,)).lastrowid
        con.commit()

        if not settings.obs_enabled:
            return _finish(con, run_id, "skipped", "OBS entegrasyonu kapalı (OBS_ENABLED=false)")
        if not settings.obs_api_token:
            return _finish(con, run_id, "skipped",
                           "OBS erişim bilgisi tanımlı değil. Bilgi İşlem'den alınan token .env → OBS_API_TOKEN'a girilmeli.")

        client = (client_factory or (lambda s: OBSClient(s.obs_base_url, s.obs_api_token)))(settings)
        step = "fetch_active"
        con.execute("SAVEPOINT sync")  # hata olursa yarım içe aktarma geri alınır, çalışma kaydı kalır
        try:
            active = client.fetch_active()
            existing = con.execute("SELECT id, obs_updated_at FROM menus WHERE obs_menu_id = ?", (active.id,)).fetchone()
            if existing and existing["obs_updated_at"] == active.updated_at:
                return _finish(con, run_id, "unchanged", f"OBS menüsü #{active.id} zaten alınmış", menu_id=existing["id"])
            if active.file_type and "pdf" not in active.file_type.lower():
                return _finish(con, run_id, "error", f"Menü dosyası PDF değil: {active.file_type}", step)

            step = "download"
            pdf = client.download(active.id)

            step = "import"
            if existing:  # OBS aynı ID ile menüyü güncellemiş: eski kaydı geçmiş olarak bırak
                con.execute("UPDATE menus SET obs_menu_id = NULL, status = 'needs_review' WHERE id = ?", (existing["id"],))
                audit(con, "system", "menu.superseded", "menus", existing["id"], f"OBS #{active.id} güncellendi")
            res = import_pdf(con, pdf, menus_dir=settings.data_dir / "menus", source="obs", title=active.title,
                             obs_menu_id=active.id, obs_updated_at=active.updated_at, actor="obs-sync")
            if res.status == "failed":
                return _finish(con, run_id, "error", f"PDF ayrıştırılamadı: {res.error}", "parse")
            if res.status == "duplicate":
                con.execute("UPDATE menus SET obs_menu_id = ?, obs_updated_at = ? WHERE id = ?",
                            (active.id, active.updated_at, res.menu_id))
                return _finish(con, run_id, "unchanged", "Aynı PDF daha önce işlenmiş", menu_id=res.menu_id)

            today = datetime.now(ZoneInfo(settings.timezone)).date()
            note = " (UYARI: menü tarihi geçmiş)" if active.week_end < today else ""
            msg = (f"OBS #{active.id} alındı: {res.items} kalem, {len(res.new_dishes)} yeni yemek, "
                   f"durum={res.menu_status}{note}")
            return _finish(con, run_id, "success", msg, menu_id=res.menu_id)
        except OBSError as e:
            con.execute("ROLLBACK TO sync")
            return _finish(con, run_id, "error", str(e), step)
        except Exception as e:  # beklenmeyen hata: logla, uygulamayı durdurma
            log.exception("OBS senkronu beklenmeyen hata")
            con.execute("ROLLBACK TO sync")
            return _finish(con, run_id, "error", f"Beklenmeyen hata: {type(e).__name__}", step)
