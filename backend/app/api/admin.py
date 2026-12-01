"""Yönetici API'si (/api/admin). Giriş dışındaki tüm uçlar oturum ister."""
from __future__ import annotations

import json
from datetime import date
from typing import Annotated, Literal
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import FileResponse, PlainTextResponse
from pydantic import BaseModel, ConfigDict, Field, field_validator

from ..db.database import audit, backup, session
from ..jobs.sync import run_sync
from ..services import admin_ops as ops
from ..services import auth, catalog
from ..services import feedback as fb
from ..services.menu_import import import_pdf
from ..services.nutrition import ALLERGEN_CODES

router = APIRouter(prefix="/api/admin", tags=["admin"])
limiter = auth.LoginLimiter()

MAX_PHOTO = 8 * 1024 * 1024
MAX_PDF = 10 * 1024 * 1024


def _s(request: Request):
    return request.app.state.settings


def _secret(request: Request) -> bytes:
    st = request.app.state
    if not getattr(st, "session_key", None):
        st.session_key = auth.load_secret(st.settings.session_secret, st.settings.data_dir)
    return st.session_key


def _same_origin(request: Request) -> bool:
    src = request.headers.get("origin") or request.headers.get("referer")
    if not src:
        return False
    u = urlparse(src)
    return f"{u.scheme}://{u.netloc}" == f"{request.url.scheme}://{request.url.netloc}"


def require_admin(request: Request) -> dict:
    data = auth.read_token(_secret(request), request.cookies.get(auth.COOKIE))
    if not data:
        raise HTTPException(401, "Oturum açmanız gerekiyor")
    with session(_s(request).database_path) as con:
        u = con.execute("SELECT id, username, password_hash FROM admin_users WHERE id = ?", (data["u"],)).fetchone()
    if not u or not auth.token_matches_user(data, u["password_hash"]):
        raise HTTPException(401, "Oturum geçersiz")
    if request.method not in ("GET", "HEAD") and not _same_origin(request):
        raise HTTPException(403, "İstek kaynağı doğrulanamadı")
    return {"id": u["id"], "username": u["username"]}


Admin = Annotated[dict, Depends(require_admin)]


def _op(fn):
    """OpError → HTTP hatası."""
    try:
        return fn()
    except ops.OpError as e:
        raise HTTPException(e.status, {"message": str(e), "problems": e.detail} if e.detail else str(e))


# ---------------- Oturum ----------------
class LoginIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    username: Annotated[str, Field(min_length=1, max_length=64)]
    password: Annotated[str, Field(min_length=1, max_length=256)]


@router.post("/login")
def login(request: Request, response: Response, body: LoginIn) -> dict:
    if not _same_origin(request):
        raise HTTPException(403, "İstek kaynağı doğrulanamadı")
    ip = request.client.host if request.client else "?"
    if limiter.blocked(ip):
        raise HTTPException(429, "Çok fazla başarısız deneme. 15 dakika sonra tekrar deneyin.")
    with session(_s(request).database_path) as con:
        u = con.execute("SELECT id, username, password_hash FROM admin_users WHERE username = ?",
                        (body.username.strip().lower(),)).fetchone()
        ok = u is not None and auth.verify_password(body.password, u["password_hash"])
        if not ok:
            limiter.fail(ip)
            audit(con, "public", "admin.login_failed", detail=json.dumps({"username": body.username[:64]}))
        else:
            limiter.reset(ip)
            con.execute("UPDATE admin_users SET last_login_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?", (u["id"],))
            audit(con, u["username"], "admin.login")
    if not ok:  # başarısız deneme yukarıda kaydedildi (session commit), sonra hata döner
        raise HTTPException(401, "Kullanıcı adı veya parola hatalı")
    response.set_cookie(auth.COOKIE, auth.make_token(_secret(request), u["id"], u["password_hash"]),
                        max_age=auth.SESSION_HOURS * 3600, httponly=True, samesite="strict",
                        secure=request.url.scheme == "https", path="/api/admin")
    return {"ok": True, "username": u["username"]}


@router.post("/logout")
def logout(request: Request, response: Response, user: Admin) -> dict:
    response.delete_cookie(auth.COOKIE, path="/api/admin")
    with session(_s(request).database_path) as con:
        audit(con, user["username"], "admin.logout")
    return {"ok": True}


@router.get("/me")
def me(user: Admin) -> dict:
    return user


# ---------------- Genel bakış ----------------
@router.get("/overview")
def overview(request: Request, user: Admin) -> dict:
    s = _s(request)
    with session(s.database_path) as con:
        q = lambda sql, *a: con.execute(sql, a).fetchone()[0]
        return {
            "dishes": {
                "real": q("SELECT COUNT(*) FROM dishes WHERE is_sample = 0 AND status <> 'archived'"),
                "incomplete": q("SELECT COUNT(*) FROM dishes WHERE is_sample = 0 AND status = 'incomplete'"),
                "review": q("SELECT COUNT(*) FROM dishes WHERE is_sample = 0 AND status = 'review'"),
                "approved": q("SELECT COUNT(*) FROM dishes WHERE is_sample = 0 AND status = 'approved'"),
                "sample": q("SELECT COUNT(*) FROM dishes WHERE is_sample = 1"),
                "noPhoto": q("""SELECT COUNT(*) FROM dishes d WHERE is_sample = 0 AND status <> 'archived'
                                AND NOT EXISTS (SELECT 1 FROM dish_photos p WHERE p.dish_id = d.id)"""),
            },
            "menus": ops.menu_list(con)[:5],
            "needsReview": q("SELECT COUNT(*) FROM menus WHERE status = 'needs_review'"),
            "feedback": q("SELECT COUNT(*) FROM feedback_responses"),
            "obs": {"enabled": s.obs_enabled, "credentialsConfigured": bool(s.obs_api_token),
                    "intervalMinutes": s.obs_sync_interval_minutes},
            "syncRuns": [dict(r) for r in con.execute("SELECT * FROM sync_runs ORDER BY id DESC LIMIT 8")],
        }


# ---------------- Malzemeler ----------------
class NutrientsIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    energy_kcal: Annotated[float, Field(ge=0, le=1000)] | None = None
    protein_g: Annotated[float, Field(ge=0, le=100)] | None = None
    carb_g: Annotated[float, Field(ge=0, le=100)] | None = None
    fat_g: Annotated[float, Field(ge=0, le=100)] | None = None
    fiber_g: Annotated[float, Field(ge=0, le=100)] | None = None
    salt_g: Annotated[float, Field(ge=0, le=100)] | None = None
    source: Literal["TurKomp", "USDA_FDC", "label", "manual_estimate", "sample_unverified"]
    source_ref: Annotated[str, Field(max_length=120)] | None = None
    note: Annotated[str, Field(max_length=500)] | None = None


class AllergenIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    code: str
    level: Literal["contains", "may_contain"]
    note: Annotated[str, Field(max_length=300)] | None = None

    @field_validator("code")
    @classmethod
    def _code(cls, v):
        if v not in ALLERGEN_CODES:
            raise ValueError("bilinmeyen alerjen kodu")
        return v


class IngredientIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name_tr: Annotated[str, Field(min_length=1, max_length=120)]
    name_en: Annotated[str, Field(max_length=120)] | None = None
    diet_class: Literal["plant", "dairy_egg_honey", "meat_fish", "unknown"]
    gluten: Literal["none", "contains", "may_contain", "unknown"]
    nutrients: NutrientsIn | None = None
    allergens: list[AllergenIn] = []


@router.get("/ingredients")
def ingredients(request: Request, user: Admin) -> list[dict]:
    with session(_s(request).database_path) as con:
        return ops.ingredient_rows(con)


@router.post("/ingredients", status_code=201)
def create_ingredient(request: Request, user: Admin, body: IngredientIn) -> dict:
    with session(_s(request).database_path) as con:
        iid = _op(lambda: ops.save_ingredient(con, None, body.model_dump()))
        audit(con, user["username"], "ingredient.create", "ingredients", iid, body.name_tr)
    return {"id": iid}


@router.put("/ingredients/{iid}")
def update_ingredient(request: Request, user: Admin, iid: int, body: IngredientIn) -> dict:
    with session(_s(request).database_path) as con:
        _op(lambda: ops.save_ingredient(con, iid, body.model_dump()))
        audit(con, user["username"], "ingredient.update", "ingredients", iid, body.name_tr)
    return {"id": iid}


@router.delete("/ingredients/{iid}")
def delete_ingredient(request: Request, user: Admin, iid: int) -> dict:
    with session(_s(request).database_path) as con:
        _op(lambda: ops.delete_ingredient(con, iid))
        audit(con, user["username"], "ingredient.delete", "ingredients", iid)
    return {"ok": True}


# ---------------- Yemekler ----------------
class DishIngredientIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    ingredient_id: int
    amount_g: Annotated[float, Field(gt=0, le=100000)] | None


class StepIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    phase: Literal["prep", "cook", "serve"]
    text_tr: Annotated[str, Field(min_length=1, max_length=1000)]
    text_en: Annotated[str, Field(max_length=1000)] | None = None
    temperature_c: Annotated[int, Field(ge=0, le=400)] | None = None
    duration_min: Annotated[int, Field(ge=0, le=2880)] | None = None


class DishIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name_tr: Annotated[str, Field(min_length=1, max_length=120)]
    name_en: Annotated[str, Field(max_length=120)] | None = None
    category: Literal["soup", "main", "side", "salad", "dessert", "drink", "bread", "vegetarian_main", "other"]
    description_tr: Annotated[str, Field(max_length=1000)] | None = None
    description_en: Annotated[str, Field(max_length=1000)] | None = None
    portion_g: Annotated[float, Field(gt=0, le=5000)] | None = None
    recipe_servings: Annotated[int, Field(gt=0, le=5000)] | None = None
    prep_min: Annotated[int, Field(ge=0, le=2880)] | None = None
    cook_min: Annotated[int, Field(ge=0, le=2880)] | None = None
    gluten_cross_contact_verified: bool = False
    status: Literal["incomplete", "review", "approved"] = "incomplete"
    ingredients: list[DishIngredientIn] = []
    steps: list[StepIn] = []
    overrides: list[AllergenIn] = []


@router.get("/dishes")
def dishes(request: Request, user: Admin) -> list[dict]:
    with session(_s(request).database_path) as con:
        return ops.list_admin_dishes(con)


@router.get("/dishes/{did}")
def dish(request: Request, user: Admin, did: int) -> dict:
    with session(_s(request).database_path) as con:
        d = _op(lambda: ops.dish_detail(con, did))
        d["suggestions"] = ops.suggestions_for(con, did)
        return d


@router.post("/dishes", status_code=201)
def create_dish(request: Request, user: Admin, body: DishIn) -> dict:
    with session(_s(request).database_path) as con:
        did = _op(lambda: ops.save_dish(con, None, _dish_payload(body)))
        audit(con, user["username"], "dish.create", "dishes", did, body.name_tr)
    return {"id": did}


@router.put("/dishes/{did}")
def update_dish(request: Request, user: Admin, did: int, body: DishIn) -> dict:
    with session(_s(request).database_path) as con:
        _op(lambda: ops.save_dish(con, did, _dish_payload(body)))
        audit(con, user["username"], "dish.update", "dishes", did, json.dumps({"status": body.status}))
    return {"id": did}


def _dish_payload(body: DishIn) -> dict:
    p = body.model_dump()
    p["gluten_cross_contact_verified"] = int(p["gluten_cross_contact_verified"])
    return p


@router.delete("/dishes/{did}")
def delete_dish(request: Request, user: Admin, did: int) -> dict:
    s = _s(request)
    with session(s.database_path) as con:
        result = _op(lambda: ops.delete_dish(con, did, s.data_dir / "photos"))
        audit(con, user["username"], f"dish.{result}", "dishes", did)
    return {"result": result}


class TargetIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    target_id: int
    overwrite: bool = False


@router.post("/dishes/{did}/merge")
def merge(request: Request, user: Admin, did: int, body: TargetIn) -> dict:
    with session(_s(request).database_path) as con:
        _op(lambda: ops.merge_dish(con, did, body.target_id))
        audit(con, user["username"], "dish.merge", "dishes", body.target_id, json.dumps({"from": did}))
    return {"id": body.target_id}


@router.post("/dishes/{did}/adopt")
def adopt(request: Request, user: Admin, did: int, body: TargetIn) -> dict:
    with session(_s(request).database_path) as con:
        _op(lambda: ops.adopt_from_sample(con, did, body.target_id, body.overwrite))
        audit(con, user["username"], "dish.adopt_sample", "dishes", did, json.dumps({"sample": body.target_id}))
    return {"id": did}


# ---------------- Fotoğraflar ----------------
@router.post("/dishes/{did}/photos", status_code=201)
async def upload_photo(request: Request, user: Admin, did: int,
                       source: Literal["cafeteria", "representative"],
                       taken_at: Annotated[date | None, Query()] = None,
                       credit: Annotated[str | None, Query(max_length=120)] = None,
                       ai_enhanced: bool = False,
                       enhancement_note: Annotated[str | None, Query(max_length=300)] = None) -> dict:
    if int(request.headers.get("content-length") or 0) > MAX_PHOTO:
        raise HTTPException(413, "Fotoğraf 8 MB'tan büyük olamaz")
    data = await request.body()
    if not data or len(data) > MAX_PHOTO:
        raise HTTPException(413 if data else 422, "Fotoğraf boş veya çok büyük")
    if ai_enhanced and not enhancement_note:
        raise HTTPException(422, "AI ile iyileştirilen fotoğrafta yapılan işlem açıklanmalı")
    s = _s(request)
    with session(s.database_path) as con:
        pid = _op(lambda: ops.add_photo(con, did, data, s.data_dir / "photos", {
            "source": source, "taken_at": taken_at.isoformat() if taken_at else None, "credit": credit,
            "ai_enhanced": ai_enhanced, "enhancement_note": enhancement_note}))
        audit(con, user["username"], "photo.upload", "dish_photos", pid, json.dumps({"dish": did, "source": source}))
    return {"id": pid}


@router.post("/photos/{pid}/primary")
def primary_photo(request: Request, user: Admin, pid: int) -> dict:
    with session(_s(request).database_path) as con:
        _op(lambda: ops.set_primary_photo(con, pid))
        audit(con, user["username"], "photo.primary", "dish_photos", pid)
    return {"ok": True}


@router.delete("/photos/{pid}")
def delete_photo(request: Request, user: Admin, pid: int) -> dict:
    s = _s(request)
    with session(s.database_path) as con:
        _op(lambda: ops.delete_photo(con, pid, s.data_dir / "photos"))
        audit(con, user["username"], "photo.delete", "dish_photos", pid)
    return {"ok": True}


# ---------------- Menüler ----------------
@router.get("/menus")
def menus(request: Request, user: Admin) -> list[dict]:
    with session(_s(request).database_path) as con:
        return ops.menu_list(con)


@router.get("/menus/{mid}")
def menu(request: Request, user: Admin, mid: int) -> dict:
    with session(_s(request).database_path) as con:
        return _op(lambda: ops.menu_detail(con, mid))


@router.post("/menus/upload", status_code=201)
async def upload_menu(request: Request, user: Admin) -> dict:
    if int(request.headers.get("content-length") or 0) > MAX_PDF:
        raise HTTPException(413, "PDF 10 MB'tan büyük olamaz")
    data = await request.body()
    if not data.startswith(b"%PDF"):
        raise HTTPException(415, "Yalnızca PDF yüklenebilir")
    s = _s(request)
    with session(s.database_path) as con:
        r = import_pdf(con, data, menus_dir=s.data_dir / "menus", source="manual_upload", actor=user["username"])
    if r.status == "failed":
        raise HTTPException(422, f"PDF okunamadı: {r.error}")
    return r.__dict__


class MenuStatusIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: Literal["published", "needs_review"]


@router.post("/menus/{mid}/status")
def menu_status(request: Request, user: Admin, mid: int, body: MenuStatusIn) -> dict:
    with session(_s(request).database_path) as con:
        n = con.execute("""UPDATE menus SET status = ?, published_at = CASE WHEN ? = 'published'
                           THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE published_at END WHERE id = ?""",
                        (body.status, body.status, mid)).rowcount
        if not n:
            raise HTTPException(404, "Menü bulunamadı")
        audit(con, user["username"], f"menu.{body.status}", "menus", mid)
    return {"ok": True}


@router.delete("/menus/{mid}")
def delete_menu(request: Request, user: Admin, mid: int) -> dict:
    with session(_s(request).database_path) as con:
        if not con.execute("DELETE FROM menus WHERE id = ?", (mid,)).rowcount:
            raise HTTPException(404, "Menü bulunamadı")
        audit(con, user["username"], "menu.delete", "menus", mid)
    return {"ok": True}


class ReassignIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    dish_id: int


@router.put("/menu-items/{item_id}")
def reassign(request: Request, user: Admin, item_id: int, body: ReassignIn) -> dict:
    with session(_s(request).database_path) as con:
        _op(lambda: ops.reassign_item(con, item_id, body.dish_id))
        audit(con, user["username"], "menu_item.reassign", "menu_items", item_id, json.dumps({"dish": body.dish_id}))
    return {"ok": True}


# ---------------- OBS, anket, sistem ----------------
@router.post("/sync")
def sync_now(request: Request, user: Admin) -> dict:
    r = run_sync(_s(request), "manual")
    with session(_s(request).database_path) as con:
        audit(con, user["username"], "obs.sync_manual", "sync_runs", r["run_id"], r["status"])
    return r


@router.get("/feedback")
def feedback_summary(request: Request, user: Admin) -> dict:
    with session(_s(request).database_path) as con:
        return fb.summary(con)


@router.get("/feedback.csv")
def feedback_csv(request: Request, user: Admin) -> PlainTextResponse:
    with session(_s(request).database_path) as con:
        text = fb.export_csv(con)
        audit(con, user["username"], "feedback.export")
    return PlainTextResponse(text, media_type="text/csv; charset=utf-8", headers={
        "Content-Disposition": f'attachment; filename="smartos-anket-{date.today().isoformat()}.csv"'})


@router.post("/backup")
def make_backup(request: Request, user: Admin) -> FileResponse:
    s = _s(request)
    path = backup(s.database_path, s.backup_dir)
    with session(s.database_path) as con:
        audit(con, user["username"], "db.backup", detail=path.name)
    return FileResponse(path, media_type="application/octet-stream", filename=path.name)


@router.get("/audit")
def audit_log(request: Request, user: Admin, limit: Annotated[int, Query(ge=1, le=500)] = 100) -> list[dict]:
    with session(_s(request).database_path) as con:
        return [dict(r) for r in con.execute("SELECT * FROM audit_log ORDER BY id DESC LIMIT ?", (limit,))]
