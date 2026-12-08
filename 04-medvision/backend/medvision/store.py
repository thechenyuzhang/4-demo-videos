"""SQLite persistence for studies (worklist), reports, agent transcripts and batch jobs."""

from __future__ import annotations

import json
import shutil
import sqlite3
import threading
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from .config import DB_PATH, STUDY_DIR

SCHEMA = """
CREATE TABLE IF NOT EXISTS studies (
  id TEXT PRIMARY KEY,
  seq INTEGER NOT NULL,
  accession TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  source TEXT NOT NULL,
  sample_id TEXT,
  batch_id TEXT,
  filename TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  channels INTEGER NOT NULL,
  patient_json TEXT NOT NULL,
  ground_truth TEXT,
  task TEXT,
  status TEXT NOT NULL,
  flag TEXT,
  analysis_json TEXT,
  report_json TEXT
);
CREATE INDEX IF NOT EXISTS idx_studies_seq ON studies(seq DESC);
CREATE TABLE IF NOT EXISTS chat (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  study_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  role TEXT NOT NULL,
  payload_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chat_study ON chat(study_id, id);
CREATE TABLE IF NOT EXISTS batches (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  total INTEGER NOT NULL,
  status TEXT NOT NULL,
  study_ids_json TEXT NOT NULL
);
"""

STATUS_ZH = {"pending": "待分析", "analyzed": "已分析", "draft": "报告草稿", "final": "已签发"}
TZ = timezone(timedelta(hours=8))  # studies are timestamped in China Standard Time


def base_time() -> datetime:
    """08:30 today (CST) — anchor for the deterministic demo worklist."""
    return datetime.now(TZ).replace(hour=8, minute=30, second=0, microsecond=0)


def now_iso() -> str:
    return datetime.now(TZ).isoformat(timespec="seconds")


class Store:
    def __init__(self, path: Path = DB_PATH) -> None:
        self.path = path
        self._lock = threading.Lock()
        with self.conn() as c:
            c.executescript(SCHEMA)

    @contextmanager
    def conn(self):
        with self._lock:
            c = sqlite3.connect(self.path, timeout=10)
            c.row_factory = sqlite3.Row
            try:
                yield c
                c.commit()
            finally:
                c.close()

    # ------------------------------------------------------------------ studies
    def reset(self) -> None:
        with self.conn() as c:
            c.executescript("DELETE FROM studies; DELETE FROM chat; DELETE FROM batches;")
        if STUDY_DIR.exists():
            shutil.rmtree(STUDY_DIR)
        STUDY_DIR.mkdir(parents=True, exist_ok=True)

    def next_seq(self) -> int:
        with self.conn() as c:
            row = c.execute("SELECT COALESCE(MAX(seq), 0) + 1 AS n FROM studies").fetchone()
            return int(row["n"])

    def study_dir(self, study_id: str) -> Path:
        d = STUDY_DIR / study_id
        d.mkdir(parents=True, exist_ok=True)
        return d

    def create_study(self, row: dict[str, Any]) -> dict[str, Any]:
        cols = ", ".join(row)
        marks = ", ".join(f":{k}" for k in row)
        with self.conn() as c:
            c.execute(f"INSERT INTO studies ({cols}) VALUES ({marks})", row)
        study = self.get_study(row["id"])
        assert study is not None
        return study

    def update_study(self, study_id: str, **fields: Any) -> dict[str, Any] | None:
        if not fields:
            return self.get_study(study_id)
        for key in ("analysis", "report", "patient"):
            if key in fields:
                fields[f"{key}_json"] = (
                    None if fields[key] is None else json.dumps(fields.pop(key), ensure_ascii=False)
                )
        fields["updated_at"] = now_iso()
        sets = ", ".join(f"{k} = :{k}" for k in fields)
        with self.conn() as c:
            c.execute(f"UPDATE studies SET {sets} WHERE id = :_id", {**fields, "_id": study_id})
        return self.get_study(study_id)

    @staticmethod
    def _row(r: sqlite3.Row) -> dict[str, Any]:
        d = dict(r)
        d["patient"] = json.loads(d.pop("patient_json"))
        d["analysis"] = json.loads(a) if (a := d.pop("analysis_json")) else None
        d["report"] = json.loads(rp) if (rp := d.pop("report_json")) else None
        d["status_zh"] = STATUS_ZH.get(d["status"], d["status"])
        d["image_url"] = f"/api/studies/{d['id']}/image.png"
        d["thumb_url"] = f"/api/studies/{d['id']}/thumb.png"
        return d

    def get_study(self, study_id: str) -> dict[str, Any] | None:
        with self.conn() as c:
            r = c.execute("SELECT * FROM studies WHERE id = ?", (study_id,)).fetchone()
        return self._row(r) if r else None

    def list_studies(self, limit: int = 200) -> list[dict[str, Any]]:
        with self.conn() as c:
            rows = c.execute("SELECT * FROM studies ORDER BY seq DESC LIMIT ?", (limit,)).fetchall()
        return [self._row(r) for r in rows]

    def delete_study(self, study_id: str) -> None:
        with self.conn() as c:
            c.execute("DELETE FROM studies WHERE id = ?", (study_id,))
            c.execute("DELETE FROM chat WHERE study_id = ?", (study_id,))
        shutil.rmtree(STUDY_DIR / study_id, ignore_errors=True)

    # ------------------------------------------------------------------ chat transcript (UI level)
    def add_chat(self, study_id: str, role: str, payload: dict[str, Any]) -> None:
        with self.conn() as c:
            c.execute(
                "INSERT INTO chat (study_id, created_at, role, payload_json) VALUES (?, ?, ?, ?)",
                (study_id, now_iso(), role, json.dumps(payload, ensure_ascii=False)),
            )

    def get_chat(self, study_id: str) -> list[dict[str, Any]]:
        with self.conn() as c:
            rows = c.execute(
                "SELECT role, created_at, payload_json FROM chat WHERE study_id = ? ORDER BY id", (study_id,)
            ).fetchall()
        return [
            {"role": r["role"], "created_at": r["created_at"], **json.loads(r["payload_json"])} for r in rows
        ]

    def clear_chat(self, study_id: str) -> None:
        with self.conn() as c:
            c.execute("DELETE FROM chat WHERE study_id = ?", (study_id,))

    # ------------------------------------------------------------------ batches
    def create_batch(self, batch_id: str, study_ids: list[str]) -> None:
        with self.conn() as c:
            c.execute(
                "INSERT INTO batches (id, created_at, total, status, study_ids_json) VALUES (?, ?, ?, ?, ?)",
                (batch_id, now_iso(), len(study_ids), "queued", json.dumps(study_ids)),
            )

    def set_batch_status(self, batch_id: str, status: str) -> None:
        with self.conn() as c:
            c.execute("UPDATE batches SET status = ? WHERE id = ?", (status, batch_id))

    def get_batch(self, batch_id: str) -> dict[str, Any] | None:
        with self.conn() as c:
            r = c.execute("SELECT * FROM batches WHERE id = ?", (batch_id,)).fetchone()
        if not r:
            return None
        d = dict(r)
        d["study_ids"] = json.loads(d.pop("study_ids_json"))
        return d

    def list_batches(self) -> list[dict[str, Any]]:
        with self.conn() as c:
            rows = c.execute("SELECT * FROM batches ORDER BY created_at DESC LIMIT 20").fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["study_ids"] = json.loads(d.pop("study_ids_json"))
            out.append(d)
        return out
