"""OBS yemekhane menüsü istemcisi.

Uç noktalar (Antalya Bilim Üniversitesi OBS, gözlemlenen):
    GET {base}/cafeteria-menu/active          → {"success": true, "data": {id, title, week_start_date, ...}}
    GET {base}/cafeteria-menu/{id}/download   → PDF

Yetkilendirme: yalnızca Bilgi İşlem'in verdiği token `.env` → OBS_API_TOKEN ile `Authorization: Bearer` başlığında
gönderilir. Kullanıcı parolası veya tarayıcı oturum çerezi kullanılmaz; kimlik doğrulama atlatılmaya çalışılmaz.
Token değeri hiçbir log'a, hata mesajına veya API yanıtına yazılmaz.
"""
from __future__ import annotations

import json
import urllib.error
import urllib.request
from dataclasses import dataclass
from datetime import date

USER_AGENT = "SmartOS/0.4 (student project; cafeteria menu reader)"
MAX_PDF_BYTES = 10 * 1024 * 1024


class OBSError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code   # unauthorized | unavailable | bad_response | too_large


@dataclass
class ActiveMenu:
    id: int
    title: str
    week_start: date
    week_end: date
    file_type: str | None
    updated_at: str | None


class OBSClient:
    def __init__(self, base_url: str, token: str, timeout: float = 20.0):
        if not token:
            raise ValueError("token gerekli")
        self.base = base_url.rstrip("/")
        self._token = token
        self.timeout = timeout

    def _get(self, path: str, accept: str) -> tuple[bytes, str]:
        req = urllib.request.Request(self.base + path, headers={
            "Authorization": f"Bearer {self._token}", "Accept": accept, "User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as r:
                body = r.read(MAX_PDF_BYTES + 1)
                if len(body) > MAX_PDF_BYTES:
                    raise OBSError("too_large", "Yanıt 10 MB sınırını aşıyor")
                return body, r.headers.get("Content-Type", "")
        except urllib.error.HTTPError as e:
            if e.code in (401, 403):
                raise OBSError("unauthorized", f"OBS erişimi reddedildi (HTTP {e.code}). Token geçersiz veya süresi dolmuş olabilir.") from None
            raise OBSError("unavailable", f"OBS HTTP {e.code} döndürdü") from None
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            raise OBSError("unavailable", f"OBS'ye ulaşılamadı: {getattr(e, 'reason', e)}") from None

    def fetch_active(self) -> ActiveMenu:
        body, _ = self._get("/cafeteria-menu/active", "application/json")
        try:
            payload = json.loads(body.decode("utf-8"))
            d = payload["data"]
            if not payload.get("success", True) or not isinstance(d, dict):
                raise ValueError("success=false")
            return ActiveMenu(
                id=int(d["id"]), title=str(d.get("title") or ""),
                week_start=date.fromisoformat(str(d["week_start_date"])[:10]),
                week_end=date.fromisoformat(str(d["week_end_date"])[:10]),
                file_type=d.get("file_type"), updated_at=d.get("updated_at"))
        except (ValueError, KeyError, TypeError, UnicodeDecodeError) as e:
            raise OBSError("bad_response", f"Beklenmeyen OBS yanıtı: {e}") from None

    def download(self, menu_id: int) -> bytes:
        body, ctype = self._get(f"/cafeteria-menu/{int(menu_id)}/download", "application/pdf")
        if not body.startswith(b"%PDF"):
            raise OBSError("bad_response", f"İndirilen dosya PDF değil ({ctype or 'bilinmeyen tür'})")
        return body
