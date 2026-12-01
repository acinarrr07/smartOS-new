"""Yönetim komutları (proje kökünden çalıştırın):

    backend\\.venv\\Scripts\\python backend\\manage.py init-db
    backend\\.venv\\Scripts\\python backend\\manage.py seed-sample
    backend\\.venv\\Scripts\\python backend\\manage.py remove-sample
    backend\\.venv\\Scripts\\python backend\\manage.py feedback-summary
    backend\\.venv\\Scripts\\python backend\\manage.py export-feedback anket.csv
    backend\\.venv\\Scripts\\python backend\\manage.py import-feedback yanitlar.csv
    backend\\.venv\\Scripts\\python backend\\manage.py backup
    backend\\.venv\\Scripts\\python backend\\manage.py import-menu menu.pdf
    backend\\.venv\\Scripts\\python backend\\manage.py list-menus
    backend\\.venv\\Scripts\\python backend\\manage.py sync-obs
"""
from __future__ import annotations

import argparse
import csv
import statistics
import sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from .config import load_settings
from .db import seed
from .db.database import audit, backup, init_db, session

from .services.feedback import EXPORT_COLS as COLS
from .services.feedback import QUESTIONS as _FQ

QUESTIONS = [(k, tr) for k, tr, _ in _FQ]


def _read_new_password(username: str) -> str:
    """Parola: SMG_ADMIN_PASSWORD ortam değişkeninden (otomasyon) veya gizli istemle iki kez sorularak alınır."""
    import getpass
    import os

    from .services.auth import password_problem

    pw = os.environ.get("SMG_ADMIN_PASSWORD")
    if pw is None:
        pw = getpass.getpass("Yeni parola: ")
        if pw != getpass.getpass("Parola (tekrar): "):
            print("Parolalar eşleşmiyor.")
            sys.exit(1)
    problem = password_problem(pw, username)
    if problem:
        print(problem)
        sys.exit(1)
    return pw


def cmd_create_admin(s, a) -> None:
    from .services.auth import hash_password

    init_db(s.database_path)
    username = a.username.strip().lower()
    if not username.replace(".", "").replace("_", "").replace("-", "").isalnum() or len(username) > 64:
        print("Kullanıcı adı yalnızca harf, rakam, nokta, alt çizgi ve tire içerebilir.")
        sys.exit(1)
    with session(s.database_path) as con:
        exists = con.execute("SELECT 1 FROM admin_users WHERE username = ?", (username,)).fetchone()
    if exists and not a.reset:
        print(f"'{username}' zaten var. Parolasını değiştirmek için --reset kullanın.")
        sys.exit(1)
    h = hash_password(_read_new_password(username))
    with session(s.database_path) as con:
        if exists:
            con.execute("UPDATE admin_users SET password_hash = ? WHERE username = ?", (h, username))
            audit(con, "cli", "admin.password_reset", detail=username)
            print(f"'{username}' parolası güncellendi; açık oturumları geçersiz oldu.")
        else:
            con.execute("INSERT INTO admin_users(username, password_hash) VALUES (?,?)", (username, h))
            audit(con, "cli", "admin.create", detail=username)
            print(f"Yönetici '{username}' oluşturuldu. Giriş: http://localhost:8000/admin/")


def cmd_list_admins(s, _a) -> None:
    with session(s.database_path) as con:
        for r in con.execute("SELECT username, created_at, last_login_at FROM admin_users ORDER BY id"):
            print(f"{r['username']:<24} oluşturma: {r['created_at'][:16]}  son giriş: {(r['last_login_at'] or '-')[:16]}")


def cmd_delete_admin(s, a) -> None:
    with session(s.database_path) as con:
        n = con.execute("DELETE FROM admin_users WHERE username = ?", (a.username.strip().lower(),)).rowcount
        if n:
            audit(con, "cli", "admin.delete", detail=a.username)
    print("Silindi." if n else "Böyle bir yönetici yok.")


def cmd_init_db(s, _a) -> None:
    init_db(s.database_path)
    print(f"Şema uygulandı: {s.database_path}")


def cmd_seed_sample(s, _a) -> None:
    init_db(s.database_path)
    with session(s.database_path) as con:
        print("Örnek veri yüklendi:", seed.seed_sample(con, datetime.now(ZoneInfo(s.timezone)).date()))


def cmd_remove_sample(s, _a) -> None:
    with session(s.database_path) as con:
        seed.remove_sample(con)
        audit(con, "cli", "seed.remove_sample")
    print("Örnek veriler silindi (gerçek kayıtlara dokunulmadı).")


def cmd_feedback_summary(s, _a) -> None:
    with session(s.database_path) as con:
        rows = con.execute("SELECT * FROM feedback_responses ORDER BY id").fetchall()
    n = len(rows)
    print(f"Toplam yanıt: {n}")
    if not n:
        print("Henüz yanıt yok.")
        return
    by_src = {}
    for r in rows:
        by_src[r["source"]] = by_src.get(r["source"], 0) + 1
    print("Kaynak:", ", ".join(f"{k}={v}" for k, v in by_src.items()))
    print(f"\n{'Soru':<42} {'n':>3} {'Ort.':>5} {'Medyan':>6}  1  2  3  4  5")
    for key, label in QUESTIONS:
        vals = [r[key] for r in rows if r[key] is not None]
        dist = [sum(1 for v in vals if v == k) for k in range(1, 6)]
        avg = f"{statistics.mean(vals):.2f}" if vals else "-"
        med = f"{statistics.median(vals):g}" if vals else "-"
        print(f"{label:<42} {len(vals):>3} {avg:>5} {med:>6}  " + "  ".join(f"{d}" for d in dist))
    comments = [r["comment"] for r in rows if r["comment"]]
    print(f"\nYorum sayısı: {len(comments)}")


def cmd_export_feedback(s, a) -> None:
    out = Path(a.path)
    with session(s.database_path) as con:
        rows = con.execute(f"SELECT {', '.join(COLS)} FROM feedback_responses ORDER BY id").fetchall()
    with out.open("w", newline="", encoding="utf-8-sig") as f:  # BOM: Excel Türkçe karakterleri doğru açar
        w = csv.writer(f)
        w.writerow(COLS)
        w.writerows([tuple(r) for r in rows])
    print(f"{len(rows)} yanıt yazıldı: {out.resolve()}")


def cmd_import_feedback(s, a) -> None:
    """Tarayıcı önizleme modundan indirilen CSV'yi (veya aynı sütunlara sahip bir dosyayı) içe aktarır.
    Aynı submitted_at değerine sahip satır zaten varsa atlanır."""
    path = Path(a.path)
    added = skipped = 0
    errors: list[str] = []
    with path.open(encoding="utf-8-sig", newline="") as f, session(s.database_path) as con:
        for ln, row in enumerate(csv.DictReader(f), start=2):
            try:
                vals = {q: int(row[q]) for q, _ in QUESTIONS}
                if not all(1 <= v <= 5 for v in vals.values()):
                    raise ValueError("puan 1-5 dışında")
                if str(row.get("consent", "")).strip() not in {"1", "true", "True"}:
                    raise ValueError("onay yok")
                ts = (row.get("submitted_at") or "").strip()
                if ts and con.execute("SELECT 1 FROM feedback_responses WHERE submitted_at = ?", (ts,)).fetchone():
                    skipped += 1
                    continue
                lang = row.get("lang") if row.get("lang") in ("tr", "en") else "tr"
                comment = (row.get("comment") or "").strip()[:2000] or None
                cols = ["lang", "source", *vals.keys(), "comment", "consent"] + (["submitted_at"] if ts else [])
                params = [lang, "import", *vals.values(), comment, 1] + ([ts] if ts else [])
                con.execute(f"INSERT INTO feedback_responses({', '.join(cols)}) VALUES ({', '.join('?' * len(cols))})",
                            params)
                added += 1
            except (KeyError, ValueError) as e:
                errors.append(f"satır {ln}: {e}")
        audit(con, "cli", "feedback.import", detail=f"{path.name}: {added} eklendi, {skipped} atlandı")
    print(f"Eklendi: {added}, zaten vardı: {skipped}, hatalı: {len(errors)}")
    for e in errors:
        print("  -", e)


def cmd_import_menu(s, a) -> None:
    from .services.menu_import import import_pdf

    init_db(s.database_path)
    path = Path(a.path)
    with session(s.database_path) as con:
        r = import_pdf(con, path.read_bytes(), menus_dir=s.data_dir / "menus", source="manual_upload", actor="cli")
    if r.status == "duplicate":
        print(f"Bu PDF daha önce içe aktarılmış (menü #{r.menu_id}, {r.week_start} – {r.week_end}). Değişiklik yapılmadı.")
        return
    if r.status == "failed":
        print(f"HATA ({r.error_code}): {r.error}")
        sys.exit(1)
    print(f"Menü #{r.menu_id} içe aktarıldı: {r.week_start} – {r.week_end}, durum: {r.menu_status}")
    print(f"  {r.items} kalem · {r.matched} mevcut yemekle eşleşti · {len(r.new_dishes)} yeni yemek (eksik veri)")
    for w in r.warnings:
        print("  UYARI:", w)
    if r.new_dishes:
        print("  Yeni (bilgisi eksik) yemekler:")
        for n in r.new_dishes:
            hint = f"   ← örnek veride benzeri: {r.suggestions[n]}" if n in r.suggestions else ""
            print(f"    - {n}{hint}")
    if r.menu_status == "needs_review":
        print("  Menü yayımlanmadı: ayrıştırma eksik görünüyor, lütfen kontrol edin.")


def cmd_list_menus(s, _a) -> None:
    with session(s.database_path) as con:
        rows = con.execute("""SELECT m.id, m.title, m.week_start, m.week_end, m.source, m.status, m.parse_method,
                                     (SELECT COUNT(*) FROM menu_items i WHERE i.menu_id = m.id) AS n
                                FROM menus m ORDER BY m.week_start DESC, m.id DESC""").fetchall()
        runs = con.execute("SELECT * FROM sync_runs ORDER BY id DESC LIMIT 5").fetchall()
    for r in rows:
        print(f"#{r['id']:<3} {r['week_start']} – {r['week_end']}  {r['source']:<13} {r['status']:<13} "
              f"{r['n']:>3} kalem  {r['title']}")
    if runs:
        print("\nSon OBS senkronları:")
        for r in runs:
            print(f"  {r['started_at'][:19]}  {r['trigger']:<8} {r['status']:<9} {r['message'] or ''}")


def cmd_sync_obs(s, _a) -> None:
    from .jobs.sync import run_sync

    init_db(s.database_path)
    r = run_sync(s, "manual")
    print(f"{r['status']}: {r['message']}")


def cmd_backup(s, _a) -> None:
    print("Yedek:", backup(s.database_path, s.backup_dir))


def main(argv: list[str] | None = None) -> None:
    p = argparse.ArgumentParser(prog="manage.py", description="SmartOS yönetim komutları")
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("init-db", help="Şemayı uygula")
    sub.add_parser("seed-sample", help="Örnek veriyi (yeniden) yükle")
    sub.add_parser("remove-sample", help="Örnek verileri sil")
    sub.add_parser("feedback-summary", help="Anket özetini yazdır")
    e = sub.add_parser("export-feedback", help="Anket yanıtlarını CSV'ye aktar")
    e.add_argument("path")
    i = sub.add_parser("import-feedback", help="Önizleme modundan indirilen CSV'yi içe aktar")
    i.add_argument("path")
    sub.add_parser("backup", help="Veri tabanını yedekle")
    m = sub.add_parser("import-menu", help="Menü PDF'ini içe aktar (OBS'den indirilmiş dosya)")
    m.add_argument("path")
    sub.add_parser("list-menus", help="Menüleri ve son OBS senkronlarını listele")
    sub.add_parser("sync-obs", help="OBS'den güncel menüyü şimdi kontrol et")
    c = sub.add_parser("create-admin", help="Yönetici hesabı oluştur (parola gizli olarak sorulur)")
    c.add_argument("username")
    c.add_argument("--reset", action="store_true", help="Var olan yöneticinin parolasını değiştir")
    sub.add_parser("list-admins", help="Yöneticileri listele")
    d = sub.add_parser("delete-admin", help="Yönetici hesabını sil")
    d.add_argument("username")
    a = p.parse_args(argv)
    s = load_settings()
    {"init-db": cmd_init_db, "seed-sample": cmd_seed_sample, "remove-sample": cmd_remove_sample,
     "feedback-summary": cmd_feedback_summary, "export-feedback": cmd_export_feedback,
     "import-feedback": cmd_import_feedback, "backup": cmd_backup, "import-menu": cmd_import_menu,
     "list-menus": cmd_list_menus, "sync-obs": cmd_sync_obs, "create-admin": cmd_create_admin,
     "list-admins": cmd_list_admins, "delete-admin": cmd_delete_admin}[a.cmd](s, a)


if __name__ == "__main__":
    sys.exit(main())
