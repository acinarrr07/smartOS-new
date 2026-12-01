"""Yemekhane menü PDF'i ayrıştırıcı.

Beklenen yapı (Antalya Bilim Üniversitesi, Kasım 2026 örneği):
    başlık satırları → "23.11.2026-27.11.2026" → gün başlıkları (PAZARTESİ … CUMA) → her satırda bir yemek kalemi

Yöntem:
  1. pdfplumber tablo çıkarımı (çizgili tablolar)
  2. Tablo bulunamazsa: kelime konumları — gün başlıklarının x konumuna göre sütunlara, y konumuna göre satırlara ayırma
  3. Sayfada metin yoksa (taranmış PDF) OCR gerekir → ParseError(code='needs_ocr')

Sonuç her zaman PDF'teki sırayı korur. Ham metin değiştirilmez; yalnızca boşluklar sadeleştirilir.
"""
from __future__ import annotations

import io
import re
from dataclasses import dataclass, field
from datetime import date, timedelta

from .textnorm import normalize

DAY_NAMES = {"pazartesi": 0, "sali": 1, "carsamba": 2, "persembe": 3, "cuma": 4, "cumartesi": 5, "pazar": 6}
DATE_RANGE = re.compile(r"(\d{1,2})[./](\d{1,2})[./](\d{4})\s*[-–—]\s*(\d{1,2})[./](\d{1,2})[./](\d{4})")
SINGLE_DATE = re.compile(r"(\d{1,2})[./](\d{1,2})[./](\d{4})")


class ParseError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


@dataclass
class ParsedItem:
    position: int          # 1'den başlar; PDF'teki satır sırası
    raw_text: str


@dataclass
class ParsedDay:
    date: date
    weekday: int
    items: list[ParsedItem] = field(default_factory=list)


@dataclass
class ParsedMenu:
    week_start: date
    week_end: date
    days: list[ParsedDay]
    method: str                    # 'table' | 'text'
    warnings: list[str] = field(default_factory=list)

    @property
    def complete(self) -> bool:
        weekdays = {d.weekday for d in self.days if d.items}
        return not self.warnings and {0, 1, 2, 3, 4} <= weekdays


def _clean(s: str | None) -> str:
    return re.sub(r"\s+", " ", (s or "").replace(" ", " ")).strip()


def _day_index(cell: str) -> int | None:
    return DAY_NAMES.get(normalize(cell))


def _find_range(text: str) -> tuple[date, date]:
    m = DATE_RANGE.search(text)
    if m:
        d1, m1, y1, d2, m2, y2 = map(int, m.groups())
        start, end = date(y1, m1, d1), date(y2, m2, d2)
        if end < start or (end - start).days > 7:
            raise ParseError("bad_dates", f"Tarih aralığı geçersiz: {m.group(0)}")
        return start, end
    singles = [date(int(y), int(mo), int(d)) for d, mo, y in SINGLE_DATE.findall(text)]
    if singles:
        return min(singles), max(singles)
    raise ParseError("no_dates", "PDF'te menü tarih aralığı bulunamadı")


def _build(header_cols: dict[int, int], rows: list[list[str]], start: date, end: date, method: str) -> ParsedMenu:
    """header_cols: sütun indeksi → hafta günü (0=Pazartesi)."""
    monday = start - timedelta(days=start.weekday())
    days = {wd: ParsedDay(date=monday + timedelta(days=wd), weekday=wd) for wd in sorted(header_cols.values())}
    for row in rows:
        for col, wd in header_cols.items():
            text = _clean(row[col]) if col < len(row) else ""
            if text:
                days[wd].items.append(ParsedItem(position=len(days[wd].items) + 1, raw_text=text))
    pm = ParsedMenu(week_start=start, week_end=end, days=list(days.values()), method=method)
    for d in pm.days:
        if not (start <= d.date <= end):
            pm.warnings.append(f"{d.date.isoformat()} günü başlıktaki tarih aralığının dışında")
        if not d.items:
            pm.warnings.append(f"{d.date.isoformat()} günü için yemek bulunamadı")
    counts = {len(d.items) for d in pm.days if d.items}
    if len(counts) > 1:
        pm.warnings.append("Günlerdeki yemek sayıları farklı; satır kayması olabilir, kontrol edin")
    return pm


def _from_tables(tables: list[list[list[str | None]]], full_text: str) -> ParsedMenu | None:
    for table in tables:
        for i, row in enumerate(table):
            cols = {c: _day_index(_clean(cell)) for c, cell in enumerate(row)}
            cols = {c: wd for c, wd in cols.items() if wd is not None}
            if len(cols) >= 3:
                body = [[_clean(c) for c in r] for r in table[i + 1:]]
                start, end = _find_range(full_text)
                return _build(cols, body, start, end, "table")
    return None


def _from_words(words: list[dict], full_text: str) -> ParsedMenu | None:
    headers = [w for w in words if _day_index(w["text"]) is not None]
    if len(headers) < 3:
        return None
    header_top = min(w["top"] for w in headers)
    headers = sorted([w for w in headers if abs(w["top"] - header_top) < 4], key=lambda w: w["x0"])
    xs = [h["x0"] for h in headers]
    footer = re.compile(r"^(not|asçibasi|ascibasi|gida|muhendisi)")
    lines: dict[int, dict[int, list[str]]] = {}
    for w in words:
        if w["top"] <= header_top + 2:
            continue
        col = max((i for i, x in enumerate(xs) if w["x0"] >= x - 3), default=None)
        if col is None:
            continue
        lines.setdefault(round(w["top"]), {}).setdefault(col, []).append(w["text"])
    rows = []
    for top in sorted(lines):
        cells = [" ".join(lines[top].get(c, [])) for c in range(len(xs))]
        if any(footer.match(normalize(c)) for c in cells if c):
            break  # imza / not bölümü
        # Menü satırlarında günlerin çoğu doludur; imza satırı gibi seyrek satırlar tablonun bittiğini gösterir
        if rows and sum(1 for c in cells if c) < min(3, len(xs)):
            break
        rows.append(cells)
    start, end = _find_range(full_text)
    return _build({i: _day_index(h["text"]) for i, h in enumerate(headers)}, rows, start, end, "text")


def parse_pdf(data: bytes) -> ParsedMenu:
    import pdfplumber  # isteğe bağlı bağımlılık: yalnızca PDF işlenirken gerekir

    try:
        pdf = pdfplumber.open(io.BytesIO(data))
    except Exception as e:  # bozuk / PDF olmayan dosya
        raise ParseError("not_pdf", f"PDF açılamadı: {e}") from e
    with pdf:
        if not pdf.pages:
            raise ParseError("empty", "PDF'te sayfa yok")
        page = pdf.pages[0]
        text = page.extract_text() or ""
        if len(text.strip()) < 20:
            raise ParseError("needs_ocr", "PDF'te okunabilir metin yok (taranmış görüntü). OCR gerekli.")
        result = _from_tables(page.extract_tables(), text)
        if result is None or not any(d.items for d in result.days):
            result = _from_words(page.extract_words(keep_blank_chars=False), text)
        if result is None:
            raise ParseError("no_layout", "Gün başlıkları (PAZARTESİ…CUMA) bulunamadı")
        if len(pdf.pages) > 1:
            result.warnings.append(f"PDF {len(pdf.pages)} sayfa; yalnızca ilk sayfa okundu")
        return result
