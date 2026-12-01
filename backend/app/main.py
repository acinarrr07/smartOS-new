"""FastAPI uygulaması.

Çalıştırma (proje kökünden):
    backend\\.venv\\Scripts\\python -m uvicorn app.main:app --app-dir backend --port 8000
"""
from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager
from datetime import datetime
from logging.handlers import RotatingFileHandler
from zoneinfo import ZoneInfo

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from .api import admin, public
from .config import Settings, load_settings
from .db import seed
from .db.database import init_db, session
from .jobs.sync import run_sync
from .services import menus

log = logging.getLogger("smg")

CSP = ("default-src 'self'; script-src 'self'; "
       "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
       "font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; "
       # Yemek yorumları: Google Form'a gönderim ve yayınlanmış e-tablodan okuma
       "connect-src 'self' https://docs.google.com https://*.googleusercontent.com; "
       "frame-ancestors 'none'; base-uri 'self'; form-action 'self'")


def _setup_logging(settings: Settings) -> None:
    settings.log_dir.mkdir(parents=True, exist_ok=True)
    if any(isinstance(h, RotatingFileHandler) for h in log.handlers):
        return
    fh = RotatingFileHandler(settings.log_dir / "app.log", maxBytes=1_000_000, backupCount=5, encoding="utf-8")
    fh.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s"))
    log.addHandler(fh)
    log.setLevel(logging.INFO)


def prepare_database(settings: Settings) -> None:
    init_db(settings.database_path)
    today = datetime.now(ZoneInfo(settings.timezone)).date()
    with session(settings.database_path) as con:
        empty = con.execute("SELECT COUNT(*) FROM dishes").fetchone()[0] == 0
        if empty:
            counts = seed.seed_sample(con, today)
            log.info("Boş veri tabanına örnek veri yüklendi: %s", counts)
        elif settings.sample_menu_follows_week and menus.follow_week(con, today):
            log.info("Örnek menü içinde bulunulan haftaya kaydırıldı")


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or load_settings()
    _setup_logging(settings)

    async def obs_loop():
        """OBS etkin ve token tanımlıysa menüyü belirli aralıklarla kontrol eder."""
        while True:
            try:
                await asyncio.to_thread(run_sync, settings, "schedule")
            except Exception:
                log.exception("Zamanlanmış OBS senkronu başarısız")
            await asyncio.sleep(settings.obs_sync_interval_minutes * 60)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        prepare_database(settings)
        log.info("Uygulama başladı (veri tabanı: %s)", settings.database_path)
        task = None
        if settings.obs_enabled and settings.obs_api_token:
            task = asyncio.create_task(obs_loop())
            log.info("OBS senkronu etkin: her %d dakikada bir", settings.obs_sync_interval_minutes)
        else:
            log.info("OBS senkronu kapalı (OBS_ENABLED=%s, token tanımlı=%s)", settings.obs_enabled, bool(settings.obs_api_token))
        yield
        if task:
            task.cancel()

    app = FastAPI(title="SmartOS API", version="0.3.0", lifespan=lifespan,
                  docs_url="/api/docs", redoc_url=None, openapi_url="/api/openapi.json")
    app.state.settings = settings

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        resp = await call_next(request)
        resp.headers.setdefault("X-Content-Type-Options", "nosniff")
        resp.headers.setdefault("Referrer-Policy", "same-origin")
        resp.headers.setdefault("X-Frame-Options", "DENY")
        if not request.url.path.startswith("/api/docs"):
            resp.headers.setdefault("Content-Security-Policy", CSP)
        if request.url.path.startswith("/api/"):
            resp.headers.setdefault("Cache-Control", "no-store")
        return resp

    @app.exception_handler(Exception)
    async def unhandled(request: Request, exc: Exception):
        log.exception("Beklenmeyen hata: %s %s", request.method, request.url.path)
        return JSONResponse({"detail": "Sunucu hatası"}, status_code=500)

    @app.get("/api/health")
    def health() -> dict:
        return {"ok": True}

    app.include_router(public.router)
    app.include_router(admin.router)

    photos = settings.data_dir / "photos"
    photos.mkdir(parents=True, exist_ok=True)
    app.mount("/media/photos", StaticFiles(directory=photos), name="photos")
    if settings.frontend_dir.is_dir():
        app.mount("/", StaticFiles(directory=settings.frontend_dir, html=True), name="frontend")
    return app


app = create_app()
