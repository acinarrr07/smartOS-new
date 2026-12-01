"""Yönetim komutları giriş noktası. Örnek: python backend/manage.py feedback-summary"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.cli import main  # noqa: E402

if __name__ == "__main__":
    main()
