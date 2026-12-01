import secrets
from pathlib import Path

import pytest

from app.api import admin as admin_api
from app.db.database import session
from app.services import auth

ORIGIN = {"Origin": "http://testserver"}
_FIXTURE = Path(__file__).parent / "fixtures" / "menu-2026-11-23.pdf"
PDF = _FIXTURE.read_bytes() if _FIXTURE.is_file() else None
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
PW = "Test-" + secrets.token_hex(8)


@pytest.fixture()
def admin(client, settings):
    admin_api.limiter.fails.clear()
    with session(settings.database_path) as con:
        con.execute("INSERT INTO admin_users(username, password_hash) VALUES ('yonetici', ?)", (auth.hash_password(PW),))
    r = client.post("/api/admin/login", json={"username": "yonetici", "password": PW}, headers=ORIGIN)
    assert r.status_code == 200
    return client


def test_password_hashing_and_policy():
    h = auth.hash_password("dogru-parola-1")
    assert h.startswith("scrypt$") and "dogru-parola-1" not in h
    assert auth.verify_password("dogru-parola-1", h) and not auth.verify_password("yanlis", h)
    assert auth.password_problem("kisa1") and auth.password_problem("sadeceharfler") is not None
    assert auth.password_problem("ali-12345678", "ali") is not None
    assert auth.password_problem("Gizli-12345") is None


def test_token_tamper_and_expiry():
    key = b"k" * 32
    t = auth.make_token(key, 1, "hash")
    assert auth.read_token(key, t)["u"] == 1
    assert auth.read_token(b"x" * 32, t) is None
    assert auth.read_token(key, t[:-2] + "AA") is None
    assert auth.read_token(key, auth.make_token(key, 1, "hash", now=0)) is None


def test_requires_login(client):
    assert client.get("/api/admin/overview").status_code == 401
    assert client.get("/api/admin/dishes").status_code == 401
    assert client.post("/api/admin/sync", headers=ORIGIN).status_code == 401


def test_login_failures_are_limited(client, settings):
    admin_api.limiter.fails.clear()
    codes = [client.post("/api/admin/login", json={"username": "x", "password": "y"}, headers=ORIGIN).status_code
             for _ in range(6)]
    assert codes == [401] * 5 + [429]
    with session(settings.database_path) as con:
        assert con.execute("SELECT COUNT(*) FROM audit_log WHERE action='admin.login_failed'").fetchone()[0] == 5
    admin_api.limiter.fails.clear()


def test_cookie_flags_and_csrf(admin):
    # Çerez HttpOnly + SameSite=Strict
    r = admin.get("/api/admin/me")
    assert r.status_code == 200 and r.json()["username"] == "yonetici"
    # Değiştiren istek Origin olmadan veya başka siteden reddedilir
    assert admin.post("/api/admin/sync").status_code == 403
    assert admin.post("/api/admin/sync", headers={"Origin": "https://evil.example"}).status_code == 403
    assert admin.post("/api/admin/sync", headers=ORIGIN).status_code == 200


def test_login_cookie_attributes(client, settings):
    admin_api.limiter.fails.clear()
    with session(settings.database_path) as con:
        con.execute("INSERT INTO admin_users(username, password_hash) VALUES ('a2', ?)", (auth.hash_password(PW),))
    r = client.post("/api/admin/login", json={"username": "a2", "password": PW}, headers=ORIGIN)
    cookie = r.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie and "path=/api/admin" in cookie


def test_password_change_invalidates_session(admin, settings):
    with session(settings.database_path) as con:
        con.execute("UPDATE admin_users SET password_hash = ? WHERE username='yonetici'", (auth.hash_password("Baska-123456"),))
    assert admin.get("/api/admin/me").status_code == 401


def _ingredient(admin, name, kcal=100, diet="plant", gluten="none", allergens=()):
    r = admin.post("/api/admin/ingredients", headers=ORIGIN, json={
        "name_tr": name, "name_en": name + " en", "diet_class": diet, "gluten": gluten,
        "nutrients": {"energy_kcal": kcal, "protein_g": 10, "carb_g": 10, "fat_g": 1, "fiber_g": 1, "salt_g": 0.1,
                      "source": "TurKomp", "source_ref": "T-1"},
        "allergens": [{"code": c, "level": "contains"} for c in allergens]})
    assert r.status_code == 201, r.text
    return r.json()["id"]


def test_dish_lifecycle_and_approval_rules(admin):
    a = _ingredient(admin, "Test Mercimek", kcal=350)
    b = _ingredient(admin, "Test Tereyağı", kcal=700, diet="dairy_egg_honey", allergens=["milk"])
    base = {"name_tr": "Test Çorbası", "category": "soup", "portion_g": 250, "recipe_servings": 10,
            "ingredients": [{"ingredient_id": a, "amount_g": 400}, {"ingredient_id": b, "amount_g": 40}],
            "steps": [{"phase": "cook", "text_tr": "Pişir"}], "overrides": []}
    # İngilizce ad yokken onay reddedilir ve hiçbir şey kaydedilmez
    r = admin.post("/api/admin/dishes", headers=ORIGIN, json={**base, "status": "approved"})
    assert r.status_code == 422 and "İngilizce" in str(r.json())
    r = admin.post("/api/admin/dishes", headers=ORIGIN, json={**base, "status": "review"})
    did = r.json()["id"]
    d = admin.get(f"/api/admin/dishes/{did}").json()
    assert round(d["calc"]["perServing"]["kcal"], 1) == round((400 * 3.5 + 40 * 7) / 10, 1)
    assert d["calc"]["diet"]["vegetarian"] and not d["calc"]["diet"]["vegan"]
    # Alerjen eki yalnızca ekler
    r = admin.put(f"/api/admin/dishes/{did}", headers=ORIGIN, json={
        **base, "name_en": "Test Soup", "status": "approved", "overrides": [{"code": "gluten", "level": "may_contain"}]})
    assert r.status_code == 200, r.text
    pub = admin.get(f"/api/public/dishes/{d['dish']['slug']}").json()
    assert pub["status"] == "approved"
    assert {(x["code"], x["level"]) for x in pub["calc"]["allergens"]} == {("milk", "contains"), ("gluten", "may_contain")}
    # Malzemenin besin değeri değişince yemek yeniden hesaplanır
    admin.put(f"/api/admin/ingredients/{a}", headers=ORIGIN, json={
        "name_tr": "Test Mercimek", "diet_class": "plant", "gluten": "none", "allergens": [],
        "nutrients": {"energy_kcal": 300, "protein_g": 10, "carb_g": 10, "fat_g": 1, "fiber_g": 1, "salt_g": 0.1, "source": "TurKomp"}})
    assert round(admin.get(f"/api/admin/dishes/{did}").json()["calc"]["perServing"]["kcal"], 1) == 148.0
    # Kullanılan malzeme silinemez
    assert admin.delete(f"/api/admin/ingredients/{a}", headers=ORIGIN).status_code == 409
    # Menüde kullanılmayan yemek silinir
    assert admin.delete(f"/api/admin/dishes/{did}", headers=ORIGIN).json()["result"] == "deleted"


def test_validation_rejects_bad_input(admin):
    assert admin.post("/api/admin/ingredients", headers=ORIGIN, json={
        "name_tr": "X", "diet_class": "vegan", "gluten": "none"}).status_code == 422
    assert admin.post("/api/admin/dishes", headers=ORIGIN, json={
        "name_tr": "X", "category": "soup", "ingredients": [{"ingredient_id": 999999, "amount_g": 10}]}).status_code == 422
    assert admin.post("/api/admin/dishes", headers=ORIGIN, json={
        "name_tr": "X", "category": "soup", "overrides": [{"code": "banana", "level": "contains"}]}).status_code == 422


def test_photo_upload_rules(admin, settings):
    did = admin.post("/api/admin/dishes", headers=ORIGIN, json={"name_tr": "Foto Test", "category": "main"}).json()["id"]
    url = f"/api/admin/dishes/{did}/photos"
    assert admin.post(url + "?source=cafeteria", content=b"GIF89a....", headers=ORIGIN).status_code == 415
    assert admin.post(url + "?source=cafeteria&ai_enhanced=true", content=PNG, headers=ORIGIN).status_code == 422
    rep = admin.post(url + "?source=representative&credit=Temsili", content=PNG, headers=ORIGIN).json()["id"]
    caf = admin.post(url + "?source=cafeteria&taken_at=2026-11-24&ai_enhanced=true&enhancement_note=Işık düzeltildi",
                     content=PNG, headers=ORIGIN).json()["id"]
    photos = admin.get(f"/api/admin/dishes/{did}").json()["photos"]
    primary = [p for p in photos if p["is_primary"]]
    assert len(primary) == 1 and primary[0]["id"] == caf  # yemekhane fotoğrafı temsilî görselin önüne geçer
    pub = admin.get(f"/api/public/dishes/{admin.get(f'/api/admin/dishes/{did}').json()['dish']['slug']}").json()
    assert pub["photo"]["source"] == "cafeteria"
    assert admin.get(pub["photo"]["url"]).status_code == 200
    admin.delete(f"/api/admin/photos/{caf}", headers=ORIGIN)
    photos = admin.get(f"/api/admin/dishes/{did}").json()["photos"]
    assert [p["id"] for p in photos if p["is_primary"]] == [rep]


@pytest.mark.skipif(PDF is None, reason="tests/fixtures/menu-2026-11-23.pdf yok")
def test_menu_upload_reassign_merge_adopt(admin):
    r = admin.post("/api/admin/menus/upload", content=PDF, headers=ORIGIN)
    assert r.status_code == 201 and r.json()["items"] == 30
    mid = r.json()["menu_id"]
    assert admin.post("/api/admin/menus/upload", content=PDF, headers=ORIGIN).json()["status"] == "duplicate"
    assert admin.post("/api/admin/menus/upload", content=b"not a pdf", headers=ORIGIN).status_code == 415

    items = admin.get(f"/api/admin/menus/{mid}").json()["items"]
    tomato = next(i for i in items if i["raw_text"] == "Domates Çorba")
    assert tomato["suggested_name"] == "Domates Çorbası"

    # Örnek veriden doldur → 'review' durumuna geçer, değerler 'sample_unverified' kaynaklı kalır
    admin.post(f"/api/admin/dishes/{tomato['dish_id']}/adopt", headers=ORIGIN, json={"target_id": tomato["suggested_dish_id"]})
    d = admin.get(f"/api/admin/dishes/{tomato['dish_id']}").json()
    assert d["dish"]["status"] == "review" and d["calc"]["sources"] == ["sample_unverified"] and d["ingredients"]
    assert admin.post(f"/api/admin/dishes/{tomato['dish_id']}/adopt", headers=ORIGIN,
                      json={"target_id": tomato["suggested_dish_id"]}).status_code == 409  # üzerine yazma onayı yok

    # Yanlış ayrı açılmış yemeği birleştir: "Pirinç Pilavı" ↔ elle açılmış "Pirinç Pilavı (Sade)"
    rice = next(i for i in items if i["raw_text"] == "Pirinç Pilavı")
    dup = admin.post("/api/admin/dishes", headers=ORIGIN, json={"name_tr": "Pirinc Pilavi Sade", "category": "side"}).json()["id"]
    sug = admin.get(f"/api/admin/dishes/{dup}").json()["suggestions"]["duplicates"]
    assert any(x["id"] == rice["dish_id"] for x in sug)
    admin.post(f"/api/admin/dishes/{dup}/merge", headers=ORIGIN, json={"target_id": rice["dish_id"]})
    assert admin.get(f"/api/admin/dishes/{dup}").status_code == 404

    # Menü kalemini başka yemeğe bağla → o yazılış bundan sonra hep o yemeğe gider
    salad = next(i for i in items if i["raw_text"] == "Açık Büfe Salata")
    assert admin.put(f"/api/admin/menu-items/{salad['id']}", headers=ORIGIN, json={"dish_id": tomato["suggested_dish_id"]}).status_code == 422
    assert admin.put(f"/api/admin/menu-items/{salad['id']}", headers=ORIGIN, json={"dish_id": rice["dish_id"]}).status_code == 200

    # Menü yayından kaldır / yayımla; menüde kullanılan yemek silinmez, arşivlenir
    assert admin.post(f"/api/admin/menus/{mid}/status", headers=ORIGIN, json={"status": "needs_review"}).status_code == 200
    assert admin.get("/api/public/menu/current").json()["source"] == "sample"
    admin.post(f"/api/admin/menus/{mid}/status", headers=ORIGIN, json={"status": "published"})
    assert admin.delete(f"/api/admin/dishes/{rice['dish_id']}", headers=ORIGIN).json()["result"] == "archived"


def test_feedback_export_and_backup(admin, settings):
    admin.post("/api/public/feedback", json={**{k: 4 for k in (
        "q_ease_of_use", "q_find_daily_menu", "q_dish_details", "q_nutrition_clarity", "q_diet_filters", "q_photos",
        "q_allergen_clarity", "q_speed", "q_overall")}, "comment": "<script>x</script>", "consent": True})
    s = admin.get("/api/admin/feedback").json()
    assert s["total"] == 1 and s["questions"][0]["mean"] == 4 and s["comments"][0]["comment"] == "<script>x</script>"
    csv_r = admin.get("/api/admin/feedback.csv")
    assert csv_r.status_code == 200 and "q_overall" in csv_r.text and "attachment" in csv_r.headers["content-disposition"]
    b = admin.post("/api/admin/backup", headers=ORIGIN)
    assert b.status_code == 200 and b.content[:15] == b"SQLite format 3"
    audit = admin.get("/api/admin/audit").json()
    assert any(a["action"] == "db.backup" for a in audit)
