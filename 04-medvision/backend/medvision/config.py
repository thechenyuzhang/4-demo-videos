"""Paths and runtime settings (all overridable through environment variables)."""

from __future__ import annotations

import os
from pathlib import Path

PROJECT_DIR = Path(os.environ.get("MEDVISION_ROOT", Path(__file__).resolve().parents[2]))
DATA_DIR = Path(os.environ.get("MEDVISION_DATA", PROJECT_DIR / "data"))
RAW_DIR = DATA_DIR / "raw"
CACHE_DIR = DATA_DIR / "cache"
STUDY_DIR = DATA_DIR / "studies"
DB_PATH = DATA_DIR / "medvision.db"
MODELS_DIR = PROJECT_DIR / "models"
SAMPLES_DIR = PROJECT_DIR / "samples"

OLLAMA_BASE_URL = os.environ.get("OLLAMA_BASE_URL", "http://localhost:11434").rstrip("/")
OLLAMA_CHAT_MODEL = os.environ.get("MEDVISION_CHAT_MODEL", "qwen3:4b-instruct-8k")
AGENT_MAX_TOKENS = int(os.environ.get("MEDVISION_AGENT_MAX_TOKENS", "900"))

API_PORT = int(os.environ.get("MEDVISION_API_PORT", "4401"))
WEB_ORIGIN = os.environ.get("MEDVISION_WEB_ORIGIN", "http://localhost:4400")

DEVICE = os.environ.get("MEDVISION_DEVICE", "mps")
SEED = 42

PDF_FONT_CANDIDATES = [
    os.environ.get("MEDVISION_PDF_FONT", ""),
    "/Library/Fonts/Arial Unicode.ttf",
    "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
    "/usr/share/fonts/truetype/arphic/uming.ttc",
]

DISCLAIMER = "仅供科研教学演示，非临床诊断"

for _d in (DATA_DIR, RAW_DIR, CACHE_DIR, STUDY_DIR):
    _d.mkdir(parents=True, exist_ok=True)
