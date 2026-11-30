"""Application configuration loaded from environment variables or .env."""

from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR.parent / ".env")
load_dotenv(BASE_DIR / ".env")

JWT_SECRET = os.getenv("SURAKSHA_JWT_SECRET", "suraksha-dev-secret-key-change-in-prod")
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_MINUTES = int(os.getenv("SURAKSHA_JWT_EXPIRE_MINUTES", "1440"))

DB_URL = os.getenv("SURAKSHA_DB_URL", f"sqlite:///{BASE_DIR / 'suraksha.db'}")

DEFAULT_DEVICE_ID = os.getenv("SURAKSHA_DEFAULT_DEVICE_ID", "pi-001")
DEFAULT_DEVICE_KEY = os.getenv("SURAKSHA_DEFAULT_DEVICE_KEY", "suraksha-pi-001-secret-key")

DEMO_EMAIL = os.getenv("SURAKSHA_DEMO_EMAIL", "warden@suraksha.local")
DEMO_PASSWORD = os.getenv("SURAKSHA_DEMO_PASSWORD", "suraksha123")

HEARTBEAT_TIMEOUT_SECONDS = 90
