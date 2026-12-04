"""SQLite persistence for AI soil image analyses in database/irrigation.db."""
from __future__ import annotations

import sqlite3
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Optional

DB_PATH = Path(__file__).resolve().parents[3] / "database" / "irrigation.db"


class SQLiteSoilService:
    def __init__(self, db_path: Path = DB_PATH) -> None:
        self._db_path = Path(db_path)
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self._db_path), check_same_thread=False)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self) -> None:
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS soil_analysis (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    image_filename TEXT NOT NULL,
                    analysis_timestamp TEXT NOT NULL,
                    predicted_condition TEXT NOT NULL,
                    moisture_percentage REAL,
                    classification_confidence REAL NOT NULL,
                    irrigation_status TEXT NOT NULL,
                    model_version TEXT NOT NULL,
                    crop_type TEXT,
                    soil_type TEXT,
                    recommendation_detail TEXT
                )
                """
            )
            conn.commit()

    def save_analysis(self, record: dict[str, Any]) -> dict[str, Any]:
        with self._lock, self._connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO soil_analysis (
                    image_filename,
                    analysis_timestamp,
                    predicted_condition,
                    moisture_percentage,
                    classification_confidence,
                    irrigation_status,
                    model_version,
                    crop_type,
                    soil_type,
                    recommendation_detail
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    record["image_filename"],
                    record["analysis_timestamp"],
                    record["predicted_condition"],
                    record.get("moisture_percentage"),
                    record["classification_confidence"],
                    record["irrigation_status"],
                    record["model_version"],
                    record.get("crop_type"),
                    record.get("soil_type"),
                    record.get("recommendation_detail"),
                ),
            )
            conn.commit()
            row_id = cur.lastrowid
            row = conn.execute("SELECT * FROM soil_analysis WHERE id = ?", (row_id,)).fetchone()
            return dict(row) if row else {"id": row_id, **record}

    def get_latest(self) -> Optional[dict[str, Any]]:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM soil_analysis ORDER BY id DESC LIMIT 1"
            ).fetchone()
            return dict(row) if row else None

    def get_history(self, limit: int = 100, range_filter: str = "all") -> list[dict[str, Any]]:
        with self._lock, self._connect() as conn:
            params: list[Any] = []
            where = ""
            now = datetime.now(timezone.utc)
            if range_filter == "daily":
                cutoff = (now - timedelta(days=1)).isoformat()
                where = "WHERE analysis_timestamp >= ?"
                params.append(cutoff)
            elif range_filter == "weekly":
                cutoff = (now - timedelta(days=7)).isoformat()
                where = "WHERE analysis_timestamp >= ?"
                params.append(cutoff)

            params.append(limit)
            rows = conn.execute(
                f"SELECT * FROM soil_analysis {where} ORDER BY id DESC LIMIT ?",
                params,
            ).fetchall()
            return [dict(r) for r in rows]


sqlite_soil_service = SQLiteSoilService()
