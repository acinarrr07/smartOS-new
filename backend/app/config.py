"""Ayarlar: ortam değişkenleri ve proje kökündeki .env dosyası (git dışında).

Gizli değerler (OBS token, oturum anahtarı) yalnızca buradan okunur; kodda sabitlenmez.
"""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
PROJECT_DIR = BACKEND_DIR.parent


def _load_dotenv(path: Path) -> None:
    """Basit .env okuyucu. Ortamda zaten tanımlı değişkenlerin üzerine yazmaz."""
    if not path.is_file():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        value = value.split(" #", 1)[0].strip().strip('"').strip("'")
        os.environ.setdefault(key.strip(), value)


def _bool(v: str | None, default: bool) -> bool:
    if v is None or v == "":
        return default
    return v.strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    data_dir: Path
    database_path: Path
    frontend_dir: Path
    log_dir: Path
    backup_dir: Path
    timezone: str
    sample_menu_follows_week: bool
    feedback_rate_limit_per_hour: int
    obs_enabled: bool
    obs_base_url: str
    obs_api_token: str  # asla loglanmaz / API'ye dönmez
    obs_sync_interval_minutes: int = 360
    session_secret: str = ""  # boşsa data/.session_secret dosyasında üretilir


def _resolve(p: str) -> Path:
    path = Path(p)
    return path if path.is_absolute() else PROJECT_DIR / path


def load_settings() -> Settings:
    _load_dotenv(PROJECT_DIR / ".env")
    data_dir = _resolve(os.environ.get("SMG_DATA_DIR", "data"))
    return Settings(
        data_dir=data_dir,
        database_path=_resolve(os.environ.get("SMG_DATABASE_PATH", str(data_dir / "smg.db"))),
        frontend_dir=_resolve(os.environ.get("SMG_FRONTEND_DIR", "frontend")),
        log_dir=data_dir / "logs",
        backup_dir=_resolve(os.environ.get("SMG_BACKUP_DIR", "backups")),
        timezone=os.environ.get("SMG_TIMEZONE", "Europe/Istanbul"),
        sample_menu_follows_week=_bool(os.environ.get("SMG_SAMPLE_MENU_FOLLOWS_WEEK"), True),
        feedback_rate_limit_per_hour=int(os.environ.get("SMG_FEEDBACK_RATE_LIMIT", "20")),
        obs_enabled=_bool(os.environ.get("OBS_ENABLED"), False),
        obs_base_url=os.environ.get("OBS_BASE_URL", "https://obsapi.antalya.edu.tr/api"),
        obs_api_token=os.environ.get("OBS_API_TOKEN", ""),
        obs_sync_interval_minutes=max(15, int(os.environ.get("OBS_SYNC_INTERVAL_MINUTES", "360"))),
        session_secret=os.environ.get("SMG_SESSION_SECRET", ""),
    )
