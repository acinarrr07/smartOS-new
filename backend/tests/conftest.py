import dataclasses
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient  # noqa: E402

from app.api import public  # noqa: E402
from app.config import load_settings  # noqa: E402
from app.main import create_app  # noqa: E402


@pytest.fixture()
def settings(tmp_path):
    base = load_settings()
    return dataclasses.replace(
        base, data_dir=tmp_path, database_path=tmp_path / "test.db", log_dir=tmp_path / "logs",
        backup_dir=tmp_path / "backups", feedback_rate_limit_per_hour=5,
    )


@pytest.fixture()
def client(settings):
    public._hits.clear()
    with TestClient(create_app(settings)) as c:
        yield c
