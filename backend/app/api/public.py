"""Herkese açık API: menü, yemekler, durum, anket gönderimi."""
from __future__ import annotations

import json
import time
from collections import defaultdict, deque
from datetime import date, datetime
from typing import Annotated, Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, Path, Query, Request
from pydantic import BaseModel, ConfigDict, Field

from ..db.database import audit, session
from ..services import catalog, menus
from ..services.nutrition import ALLERGEN_CODES

router = APIRouter(prefix="/api/public", tags=["public"])


def _settings(request: Request):
    return request.app.state.settings


def today_local(request: Request) -> date:
    return datetime.now(ZoneInfo(_settings(request).timezone)).date()


@router.get("/status")
def status(request: Request) -> dict:
    s = _settings(request)
    with session(s.database_path) as con:
        real = con.execute("SELECT COUNT(*) FROM dishes WHERE is_sample = 0 AND status <> 'archived'").fetchone()[0]
        sample = con.execute("SELECT COUNT(*) FROM dishes WHERE is_sample = 1").fetchone()[0]
        last = con.execute("SELECT status, started_at, finished_at, message FROM sync_runs ORDER BY id DESC LIMIT 1").fetchone()
    return {
        "dishes": {"real": real, "sample": sample},
        "obs": {
            "enabled": s.obs_enabled,
            "credentialsConfigured": bool(s.obs_api_token),  # değer asla döndürülmez
            "lastRun": dict(last) if last else None,
        },
        "today": today_local(request).isoformat(),
    }


@router.get("/menu/current")
def current_menu(request: Request) -> dict:
    with session(_settings(request).database_path) as con:
        menu, stale = menus.select_current_menu(con, today_local(request))
        if not menu:
            raise HTTPException(404, "Yayımlanmış menü yok")
        return menus.menu_payload(con, menu, stale)


@router.get("/dishes")
def list_dishes(
    request: Request,
    q: Annotated[str | None, Query(max_length=80)] = None,
    vegan: bool = False, vegetarian: bool = False, glutenFree: bool = False,
    lowKcal: bool = False, highProtein: bool = False, allergenFree: bool = False,
    exclude: Annotated[str | None, Query(max_length=200, description="Virgülle ayrılmış alerjen kodları")] = None,
) -> list[dict]:
    codes = [c for c in (exclude or "").split(",") if c]
    bad = [c for c in codes if c not in ALLERGEN_CODES]
    if bad:
        raise HTTPException(422, f"Bilinmeyen alerjen kodu: {', '.join(bad)}")
    f = {"q": q, "vegan": vegan, "vegetarian": vegetarian, "glutenFree": glutenFree, "lowKcal": lowKcal,
         "highProtein": highProtein, "allergenFree": allergenFree, "exclude": codes}
    with session(_settings(request).database_path) as con:
        return [d for d in catalog.list_dishes(con) if catalog.matches(d, f)]


@router.get("/dishes/{slug}")
def get_dish(request: Request, slug: Annotated[str, Path(max_length=120, pattern=r"^[a-z0-9-]+$")]) -> dict:
    with session(_settings(request).database_path) as con:
        d = catalog.get_dish(con, slug)
    if not d:
        raise HTTPException(404, "Yemek bulunamadı")
    return d


# ---------------- Anket ----------------
Likert = Annotated[int, Field(ge=1, le=5)]


class FeedbackIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    lang: Literal["tr", "en"] = "tr"
    q_ease_of_use: Likert
    q_find_daily_menu: Likert
    q_dish_details: Likert
    q_nutrition_clarity: Likert
    q_diet_filters: Likert
    q_photos: Likert
    q_allergen_clarity: Likert
    q_speed: Likert
    q_overall: Likert
    comment: Annotated[str | None, Field(max_length=2000)] = None
    consent: Literal[True, 1]


_hits: dict[str, deque] = defaultdict(deque)


def _rate_limited(ip: str, limit: int) -> bool:
    now = time.monotonic()
    q = _hits[ip]
    while q and now - q[0] > 3600:
        q.popleft()
    if len(q) >= limit:
        return True
    q.append(now)
    return False


@router.post("/feedback", status_code=201)
def submit_feedback(request: Request, body: FeedbackIn) -> dict:
    s = _settings(request)
    ip = request.client.host if request.client else "unknown"
    if _rate_limited(ip, s.feedback_rate_limit_per_hour):
        raise HTTPException(429, "Çok fazla gönderim. Lütfen daha sonra tekrar deneyin.")
    data = body.model_dump()
    comment = (data.pop("comment") or "").strip() or None
    data.pop("consent")
    cols = list(data.keys())
    with session(s.database_path) as con:
        cur = con.execute(
            f"INSERT INTO feedback_responses({', '.join(cols)}, comment, consent, source) "
            f"VALUES ({', '.join('?' * len(cols))}, ?, 1, 'web')",
            (*data.values(), comment))
        audit(con, "public", "feedback.create", "feedback_responses", cur.lastrowid, json.dumps({"lang": data["lang"]}))
        return {"ok": True, "id": cur.lastrowid, "stored": "server"}
