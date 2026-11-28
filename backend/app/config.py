from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BASE_DIR.parent

DATA_DIR = Path(os.getenv("STUDIO_DATA_DIR", str(BASE_DIR / "data")))
DB_PATH = DATA_DIR / "studio.db"
COVERS_DIR = DATA_DIR / "covers"
PLATES_DIR = DATA_DIR / "plates"
SPOOL_DIR = DATA_DIR / "spool"
DEFAULT_PLATES_DIR = PROJECT_ROOT / "default_plates"

FRONTEND_DIST_DIR = Path(os.getenv("STUDIO_FRONTEND_DIST", str(PROJECT_ROOT / "dist")))

SIMULATE_HARDWARE = os.getenv("SIMULATE_HARDWARE", "false").lower() in ("1", "true", "yes")
SEED_DEMO_BOOKS = os.getenv("SEED_DEMO_BOOKS", "true").lower() in ("1", "true", "yes")
CUPS_SERVER = os.getenv("CUPS_SERVER", "")
CUPS_PRINTER_NAME = os.getenv("CUPS_PRINTER_NAME", "")
INKJET_IPP_URI = os.getenv("INKJET_IPP_URI", "")


def ensure_data_dirs() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    COVERS_DIR.mkdir(parents=True, exist_ok=True)
    PLATES_DIR.mkdir(parents=True, exist_ok=True)
    SPOOL_DIR.mkdir(parents=True, exist_ok=True)
