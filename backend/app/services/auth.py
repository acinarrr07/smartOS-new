"""Yönetici kimlik doğrulaması (yalnızca standart kütüphane).

  * Parola: hashlib.scrypt (n=2^14, r=8, p=1), rastgele 16 baytlık tuz. Düz metin parola hiçbir yerde saklanmaz.
  * Oturum: HMAC-SHA256 ile imzalı, süreli çerez (HttpOnly, SameSite=Strict). Parola değişince eski oturumlar geçersizleşir.
  * CSRF: değiştiren isteklerde Origin/Referer aynı site olmalı ve gövde JSON (veya dosya) olmalı; SameSite=Strict ek koruma.
  * Giriş denemeleri IP başına sınırlandırılır.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time
from collections import defaultdict, deque
from pathlib import Path

N, R, P = 2 ** 14, 8, 1
SESSION_HOURS = 8
COOKIE = "smg_admin"
MIN_PASSWORD = 10


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=N, r=R, p=P, dklen=32)
    return f"scrypt${N}${R}${P}${base64.b64encode(salt).decode()}${base64.b64encode(dk).decode()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        algo, n, r, p, salt, dk = stored.split("$")
        if algo != "scrypt":
            return False
        calc = hashlib.scrypt(password.encode("utf-8"), salt=base64.b64decode(salt), n=int(n), r=int(r), p=int(p),
                              dklen=len(base64.b64decode(dk)))
        return hmac.compare_digest(calc, base64.b64decode(dk))
    except (ValueError, TypeError):
        return False


def password_problem(password: str, username: str = "") -> str | None:
    if len(password) < MIN_PASSWORD:
        return f"Parola en az {MIN_PASSWORD} karakter olmalı"
    if username and username.lower() in password.lower():
        return "Parola kullanıcı adını içermemeli"
    if password.isdigit() or password.isalpha():
        return "Parola hem harf hem rakam/sembol içermeli"
    return None


def load_secret(explicit: str, data_dir: Path) -> bytes:
    """SMG_SESSION_SECRET yoksa data/.session_secret dosyasında rastgele bir anahtar üretip saklar (git dışında)."""
    if explicit:
        return explicit.encode("utf-8")
    f = data_dir / ".session_secret"
    if f.is_file():
        return f.read_bytes()
    data_dir.mkdir(parents=True, exist_ok=True)
    key = secrets.token_bytes(32)
    f.write_bytes(key)
    return key


def _b64(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).decode().rstrip("=")


def _unb64(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def _pw_fingerprint(password_hash: str) -> str:
    return hashlib.sha256(password_hash.encode()).hexdigest()[:16]


def make_token(secret: bytes, user_id: int, password_hash: str, now: float | None = None) -> str:
    issued = time.time() if now is None else now
    body = json.dumps({"u": user_id, "e": int(issued + SESSION_HOURS * 3600),
                       "f": _pw_fingerprint(password_hash), "n": secrets.token_hex(8)}, separators=(",", ":")).encode()
    sig = hmac.new(secret, body, hashlib.sha256).digest()
    return _b64(body) + "." + _b64(sig)


def read_token(secret: bytes, token: str | None) -> dict | None:
    if not token or "." not in token:
        return None
    try:
        body_s, sig_s = token.split(".", 1)
        body = _unb64(body_s)
        if not hmac.compare_digest(hmac.new(secret, body, hashlib.sha256).digest(), _unb64(sig_s)):
            return None
        data = json.loads(body)
        if data["e"] < time.time():
            return None
        return data
    except (ValueError, KeyError, TypeError):
        return None


def token_matches_user(data: dict, password_hash: str) -> bool:
    return hmac.compare_digest(data.get("f", ""), _pw_fingerprint(password_hash))


class LoginLimiter:
    """IP başına 15 dakikada en fazla `limit` başarısız deneme."""

    def __init__(self, limit: int = 5, window: int = 900):
        self.limit, self.window = limit, window
        self.fails: dict[str, deque] = defaultdict(deque)

    def blocked(self, key: str) -> bool:
        q, now = self.fails[key], time.monotonic()
        while q and now - q[0] > self.window:
            q.popleft()
        return len(q) >= self.limit

    def fail(self, key: str) -> None:
        self.fails[key].append(time.monotonic())

    def reset(self, key: str) -> None:
        self.fails.pop(key, None)
