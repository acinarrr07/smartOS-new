"""Türkçe duyarlı metin normalizasyonu (arama ve menü eşleştirme).

frontend/js/nutrition.js → normalize() ile aynı sonucu üretir.
"""
from __future__ import annotations

import re
import unicodedata


def normalize(text: str | None) -> str:
    s = str(text or "")
    s = s.replace("İ", "i").replace("I", "ı").lower()
    s = unicodedata.normalize("NFD", s)
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    s = s.replace("ı", "i")
    s = re.sub(r"[^a-z0-9\s]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def slugify(text: str) -> str:
    return normalize(text).replace(" ", "-")
