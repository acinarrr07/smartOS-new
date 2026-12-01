import csv
from datetime import date, timedelta

from app.cli import main as cli_main
from app.db.database import session
from app.services import menus

VALID = {
    "lang": "tr", "q_ease_of_use": 5, "q_find_daily_menu": 4, "q_dish_details": 4, "q_nutrition_clarity": 3,
    "q_diet_filters": 5, "q_photos": 2, "q_allergen_clarity": 4, "q_speed": 5, "q_overall": 4,
    "comment": "Güzel", "consent": True,
}


def test_health_and_security_headers(client):
    r = client.get("/api/health")
    assert r.status_code == 200 and r.json() == {"ok": True}
    assert r.headers["x-content-type-options"] == "nosniff"
    assert "default-src 'self'" in r.headers["content-security-policy"]


def test_frontend_is_served(client):
    r = client.get("/")
    assert r.status_code == 200 and "SmartOS" in r.text


def test_status_never_returns_token(client):
    body = client.get("/api/public/status").json()
    assert body["dishes"]["sample"] == 18 and body["dishes"]["real"] == 0
    assert "token" not in str(body).lower().replace("credentialsconfigured", "")


def test_current_menu_shape(client):
    m = client.get("/api/public/menu/current").json()
    assert m["source"] == "sample" and m["stale"] is False
    assert len(m["days"]) == 5 and all(len(d["items"]) == 5 for d in m["days"])
    monday = date.fromisoformat(m["weekStart"])
    assert monday.weekday() == 0
    first = m["days"][0]["items"][0]
    assert first["dish"]["slug"] == "mercimek-corbasi" and first["matchStatus"] == "exact"


def test_dish_nutrition_matches_hand_calculation(client):
    d = client.get("/api/public/dishes/mercimek-corbasi").json()
    # 400 g mercimek ×3.45 + 150 soğan ×0.40 + 150 havuç ×0.41 + 30 un ×3.64 + 40 tereyağı ×7.17
    # + 30 ayçiçek ×8.84 + 20 salça ×0.82 + 3 karabiber ×2.51 = 2186.63 kcal / 10 porsiyon
    assert round(d["calc"]["perServing"]["kcal"], 1) == 218.7
    # tuz: 15 g eklenen tuz + malzemelerden ≈0.40 g = 15.40 g / 10
    assert round(d["calc"]["perServing"]["salt"], 2) == 1.54
    assert d["calc"]["diet"]["vegetarian"] and not d["calc"]["diet"]["vegan"]
    assert {a["code"] for a in d["calc"]["allergens"]} == {"gluten", "milk"}
    assert d["isSample"] is True and d["calc"]["sources"] == ["sample_unverified"]


def test_incomplete_dish(client):
    d = client.get("/api/public/dishes/tavuklu-sebzeli-makarna").json()
    assert d["status"] == "incomplete"
    assert d["calc"]["perServing"]["kcal"] is None
    assert set(d["calc"]["missingFields"]) >= {"ingredients", "recipe", "nutrition", "allergens", "translation"}


def test_dish_not_found_and_bad_slug(client):
    assert client.get("/api/public/dishes/yok-boyle-yemek").status_code == 404
    assert client.get("/api/public/dishes/BAD!slug").status_code == 422


def test_filters_combine(client):
    slugs = lambda q: {d["slug"] for d in client.get("/api/public/dishes" + q).json()}
    vegan = slugs("?vegan=true")
    assert "mevsim-salata" in vegan and "mercimek-corbasi" not in vegan
    assert slugs("?vegan=true&glutenFree=true") == {s for s in vegan if s in slugs("?glutenFree=true")}
    assert slugs("?q=CORBA") == {"mercimek-corbasi", "ezogelin-corbasi", "domates-corbasi", "yayla-corbasi"}
    assert slugs("?q=chicken") == {"tavuk-sote"}
    no_milk = slugs("?exclude=milk")
    assert "cacik" not in no_milk and "tavuklu-sebzeli-makarna" not in no_milk  # alerjeni bilinmeyen dahil edilmez
    assert client.get("/api/public/dishes?exclude=banana").status_code == 422


def test_feedback_valid_and_invalid(client, settings):
    r = client.post("/api/public/feedback", json=VALID)
    assert r.status_code == 201 and r.json()["stored"] == "server"
    assert client.post("/api/public/feedback", json={**VALID, "consent": False}).status_code == 422
    assert client.post("/api/public/feedback", json={**VALID, "q_overall": 6}).status_code == 422
    missing = dict(VALID); missing.pop("q_speed")
    assert client.post("/api/public/feedback", json=missing).status_code == 422
    assert client.post("/api/public/feedback", json={**VALID, "extra": 1}).status_code == 422
    with session(settings.database_path) as con:
        rows = con.execute("SELECT * FROM feedback_responses").fetchall()
    assert len(rows) == 1 and rows[0]["q_overall"] == 4 and rows[0]["comment"] == "Güzel"


def test_feedback_rate_limit(client):
    codes = [client.post("/api/public/feedback", json=VALID).status_code for _ in range(6)]
    assert codes[:5] == [201] * 5 and codes[5] == 429


def test_stale_menu_flag(client, settings):
    with session(settings.database_path) as con:
        menu, stale = menus.select_current_menu(con, date.today() + timedelta(days=60))
    assert menu is not None and stale is True


def test_follow_week_shifts_only_sample_menu(client, settings):
    with session(settings.database_path) as con:
        before = con.execute("SELECT week_start FROM menus WHERE source='sample'").fetchone()[0]
        assert menus.follow_week(con, date.fromisoformat(before) + timedelta(days=14)) is True
        after = con.execute("SELECT week_start FROM menus WHERE source='sample'").fetchone()[0]
        dates = {r[0] for r in con.execute("SELECT DISTINCT serve_date FROM menu_items")}
    assert date.fromisoformat(after) - date.fromisoformat(before) == timedelta(days=14)
    assert min(dates) == after


def test_cli_export_import_roundtrip(client, settings, tmp_path, monkeypatch, capsys):
    client.post("/api/public/feedback", json=VALID)
    monkeypatch.setattr("app.cli.load_settings", lambda: settings)
    out = tmp_path / "out.csv"
    cli_main(["export-feedback", str(out)])
    rows = list(csv.DictReader(out.open(encoding="utf-8-sig")))
    assert len(rows) == 1 and rows[0]["comment"] == "Güzel"

    preview = tmp_path / "preview.csv"
    with preview.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["submitted_at", "lang", "source", *[k for k in VALID if k.startswith("q_")],
                                           "comment", "consent"])
        w.writeheader()
        w.writerow({**{k: v for k, v in VALID.items() if k.startswith("q_")}, "submitted_at": "2026-11-25T10:00:00Z",
                    "lang": "en", "source": "web-preview", "comment": "ok", "consent": 1})
        w.writerow({**{k: v for k, v in VALID.items() if k.startswith("q_")}, "submitted_at": "2026-11-25T11:00:00Z",
                    "lang": "tr", "source": "web-preview", "comment": "", "consent": 0})
    cli_main(["import-feedback", str(preview)])
    cli_main(["import-feedback", str(preview)])  # ikinci kez: tekrar eklenmemeli
    with session(settings.database_path) as con:
        assert con.execute("SELECT COUNT(*) FROM feedback_responses").fetchone()[0] == 2
    cli_main(["feedback-summary"])
    assert "Toplam yanıt: 2" in capsys.readouterr().out


def test_backup(client, settings, monkeypatch):
    monkeypatch.setattr("app.cli.load_settings", lambda: settings)
    cli_main(["backup"])
    assert len(list(settings.backup_dir.glob("smg-*.db"))) == 1
