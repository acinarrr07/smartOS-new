import dataclasses
from datetime import date
from pathlib import Path

import pytest

from app.db.database import init_db, session
from app.jobs.sync import run_sync
from app.services import matching, pdf_menu
from app.services.menu_import import import_pdf
from app.services.menus import select_current_menu
from app.services.obs_client import ActiveMenu, OBSError

FIXTURE = Path(__file__).parent / "fixtures" / "menu-2026-11-23.pdf"
if not FIXTURE.is_file():  # gerçek menü PDF'i depoya eklenmediyse bu testler atlanır
    pytest.skip("tests/fixtures/menu-2026-11-23.pdf yok", allow_module_level=True)
PDF = FIXTURE.read_bytes()

EXPECTED = {
    "2026-11-23": ["Domates Çorba", "Et Yahni", "Bulgur Pilavı", "Kış Türlüsü", "Açık Büfe Salata", "Kadayıf"],
    "2026-11-24": ["Yayla Çorba", "Tavuk Izgara", "Spagetti Makarna", "Domatesli Brokoli", "Açık Büfe Salata", "Portakal"],
    "2026-11-25": ["Şehriye Çorba", "Adana Köfte", "Pirinç Pilavı", "Çıtır Kabak", "Açık Büfe Salata", "Tarçınlı İrmik Puding"],
    "2026-11-26": ["Sebze Çorba", "Balık Hamsi", "Erişte Makarna", "Ispanak Kavurma", "Açık Büfe Salata", "Helva"],
    "2026-11-27": ["Mercimek Çorba", "Etli Taze Fasulye", "Pirinç Pilavı", "Sütlü Patates", "Açık Büfe Salata", "Kabak Tatlısı"],
}


def as_dict(pm):
    return {d.date.isoformat(): [i.raw_text for i in d.items] for d in pm.days}


def test_parse_real_pdf_table_method():
    pm = pdf_menu.parse_pdf(PDF)
    assert pm.method == "table"
    assert (pm.week_start, pm.week_end) == (date(2026, 11, 23), date(2026, 11, 27))
    assert as_dict(pm) == EXPECTED
    assert pm.complete and pm.warnings == []


def test_parse_real_pdf_word_fallback_gives_same_result(monkeypatch):
    # Tablo çıkarımı başarısız olsa bile kelime konumlarından aynı menü elde edilmeli (imza satırı dahil edilmeden)
    monkeypatch.setattr(pdf_menu, "_from_tables", lambda tables, text: None)
    pm = pdf_menu.parse_pdf(PDF)
    assert pm.method == "text"
    assert as_dict(pm) == EXPECTED


def test_parse_rejects_non_pdf():
    with pytest.raises(pdf_menu.ParseError) as e:
        pdf_menu.parse_pdf(b"bu bir pdf degil")
    assert e.value.code == "not_pdf"


def test_date_range_validation():
    assert pdf_menu._find_range("x 23.11.2026-27.11.2026 y") == (date(2026, 11, 23), date(2026, 11, 27))
    with pytest.raises(pdf_menu.ParseError):
        pdf_menu._find_range("27.11.2026-23.11.2026")


def test_canonical_suffix_rules():
    assert matching.canonical("Domates Çorba") == matching.canonical("Domates Çorbası")
    assert matching.canonical("Et Yahni") == matching.canonical("Et Yahnisi")
    assert matching.canonical("Pirinç Pilavı") != matching.canonical("Şehriyeli Pirinç Pilavı")
    assert matching.canonical("Tavuk Izgara") != matching.canonical("Tavuk Sote")


def test_category_guess():
    assert matching.guess_category("Sebze Çorba", 1) == "soup"
    assert matching.guess_category("Kabak Tatlısı", 6) == "dessert"
    assert matching.guess_category("Açık Büfe Salata", 5) == "salad"
    assert matching.guess_category("Adana Köfte", 2) == "main"


@pytest.fixture()
def db(settings):
    init_db(settings.database_path)
    return settings


def test_import_creates_menu_and_incomplete_dishes(db):
    from app.db.seed import seed_sample

    with session(db.database_path) as con:
        seed_sample(con, date(2026, 11, 30))
        r = import_pdf(con, PDF, menus_dir=db.data_dir / "menus", source="manual_upload")
        assert r.status == "imported" and r.menu_status == "published" and r.items == 30
        # Açık Büfe Salata 5 kez (4 tekrar), Pirinç Pilavı 2 kez (1 tekrar) → 30 kalem, 25 farklı yemek
        assert len(r.new_dishes) == 25 and r.matched == 5
        # Örnek veride birebir aynı adı taşıyan yemek de gerçek menüye bağlanmaz (yalnızca öneri)
        assert r.suggestions["Bulgur Pilavı"] == "Bulgur Pilavı"
        # Örnek veride karşılığı olanlar yalnızca öneri; gerçek menüye bağlanmadı
        assert r.suggestions["Domates Çorba"] == "Domates Çorbası"
        assert r.suggestions["Et Yahni"] == "Et Yahnisi"
        linked_sample = con.execute("""SELECT COUNT(*) FROM menu_items i JOIN dishes d ON d.id = i.dish_id
                                        WHERE i.menu_id = ? AND d.is_sample = 1""", (r.menu_id,)).fetchone()[0]
        assert linked_sample == 0
        cats = dict(con.execute("SELECT name_tr, category FROM dishes WHERE is_sample = 0").fetchall())
        assert cats["Kadayıf"] == "dessert" and cats["Mercimek Çorba"] == "soup"
        assert (db.data_dir / "menus").glob("2026-11-23_*.pdf")

        # Aynı PDF tekrar → işlenmez
        again = import_pdf(con, PDF, menus_dir=db.data_dir / "menus", source="manual_upload")
        assert again.status == "duplicate" and again.menu_id == r.menu_id
        assert con.execute("SELECT COUNT(*) FROM menus WHERE source='manual_upload'").fetchone()[0] == 1

        # Gerçek menü varken örnek menü gösterilmez; gerçek menü geçmişte → stale
        menu, stale = select_current_menu(con, date(2026, 11, 30))
        assert menu["source"] == "manual_upload" and stale is True
        menu, stale = select_current_menu(con, date(2026, 11, 25))
        assert menu["source"] == "manual_upload" and stale is False


def test_second_week_reuses_dishes(db):
    with session(db.database_path) as con:
        import_pdf(con, PDF, menus_dir=db.data_dir / "menus", source="manual_upload")
        before = con.execute("SELECT COUNT(*) FROM dishes").fetchone()[0]
        m = matching.match_or_create(con, "Domates Çorbası", 1)  # ek farkı → aynı yemek
        assert m.status == "exact" and not m.created
        m2 = matching.match_or_create(con, "  açık büfe SALATA ", 5)
        assert m2.status == "exact"
        assert con.execute("SELECT COUNT(*) FROM dishes").fetchone()[0] == before


def test_api_serves_imported_menu(client, settings):
    with session(settings.database_path) as con:
        import_pdf(con, PDF, menus_dir=settings.data_dir / "menus", source="manual_upload")
    m = client.get("/api/public/menu/current").json()
    assert m["source"] == "manual_upload" and m["weekStart"] == "2026-11-23"
    first = m["days"][0]["items"][0]
    assert first["rawText"] == "Domates Çorba" and first["dish"]["status"] == "incomplete"
    assert first["dish"]["calc"]["perServing"]["kcal"] is None  # veri uydurulmaz
    d = client.get(f"/api/public/dishes/{first['dish']['slug']}").json()
    assert d["tr"]["name"] == "Domates Çorba"


# ---------------- OBS senkronu (sahte istemci) ----------------
class FakeClient:
    def __init__(self, active=None, pdf=PDF, error=None):
        self.active, self.pdf, self.error, self.downloads = active, pdf, error, 0

    def fetch_active(self):
        if self.error:
            raise self.error
        return self.active

    def download(self, menu_id):
        self.downloads += 1
        return self.pdf


ACTIVE = ActiveMenu(id=150, title="Haftalık Menü 23-27 Kasım", week_start=date(2026, 11, 23),
                    week_end=date(2026, 11, 27), file_type="application/pdf", updated_at="2026-11-22T09:00:00Z")


def test_sync_skips_without_credentials(db):
    r = run_sync(dataclasses.replace(db, obs_enabled=True, obs_api_token=""))
    assert r["status"] == "skipped" and "token" in r["message"].lower()
    r = run_sync(db)  # OBS_ENABLED=false
    assert r["status"] == "skipped"


def test_sync_imports_once_and_detects_unchanged(db):
    s = dataclasses.replace(db, obs_enabled=True, obs_api_token="test-token")
    fake = FakeClient(ACTIVE)
    r1 = run_sync(s, client_factory=lambda _: fake)
    assert r1["status"] == "success" and "30 kalem" in r1["message"]
    r2 = run_sync(s, client_factory=lambda _: fake)
    assert r2["status"] == "unchanged" and fake.downloads == 1
    with session(s.database_path) as con:
        row = con.execute("SELECT obs_menu_id, source, title FROM menus WHERE source='obs'").fetchone()
        assert row["obs_menu_id"] == 150 and row["title"] == "Haftalık Menü 23-27 Kasım"
        assert con.execute("SELECT COUNT(*) FROM sync_runs").fetchone()[0] == 2


def test_sync_error_is_logged_and_nothing_partial_saved(db):
    s = dataclasses.replace(db, obs_enabled=True, obs_api_token="secret-value")
    r = run_sync(s, client_factory=lambda _: FakeClient(error=OBSError("unauthorized", "OBS erişimi reddedildi (HTTP 401)")))
    assert r["status"] == "error" and r["step"] == "fetch_active"
    assert "secret-value" not in r["message"]
    bad = run_sync(s, client_factory=lambda _: FakeClient(ACTIVE, pdf=b"%PDF-bozuk"))
    assert bad["status"] == "error"
    with session(s.database_path) as con:
        assert con.execute("SELECT COUNT(*) FROM menus WHERE source='obs'").fetchone()[0] == 0
        statuses = [r[0] for r in con.execute("SELECT status FROM sync_runs ORDER BY id")]
        assert statuses == ["error", "error"]
