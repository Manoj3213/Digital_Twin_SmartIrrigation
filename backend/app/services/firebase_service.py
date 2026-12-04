"""Firebase Realtime Database service with safe local JSON fallback."""
from __future__ import annotations

import json
import logging
import os
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

from app.config import Config

logger = logging.getLogger("solar_awh.firebase")


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


DEFAULT_CONFIG: dict[str, Any] = {
    "data_mode": Config.DEFAULT_DATA_MODE,  # "simulation" | "hardware"
    "irrigation_mode": "auto",               # "auto" | "manual"
    "soil_moisture_min": 35.0,
    "soil_moisture_target": 62.0,
    "waterlogging_threshold": 78.0,
    "use_custom_thresholds": False,
    "low_confidence_threshold": 0.55,
    "low_water_threshold": 15.0,             # tank % below which alerts trigger & auto irrigation blocks
    "critical_water_threshold": 8.0,
    "low_battery_threshold": 20.0,           # battery % below which alerts trigger
    "tank_capacity_liters": Config.TANK_CAPACITY_LITERS,
    "solar_rated_watts": Config.SOLAR_RATED_WATTS,
    "pump_flow_rate_lpm": Config.PUMP_FLOW_RATE_LPM,
    "polling_interval_sec": 4,
    "hardware_timeout_sec": Config.HARDWARE_TIMEOUT_SECONDS,
    "awh_enabled": True,
    "esp32_device_id": "esp32-awh-01",
    "crop_type": "Maize / Sweetcorn",
    "soil_type": "Red Loam",
    "location_name": "Andhra Pradesh Demo Plot",
}


class FirebaseService:
    """Persists telemetry, pump state, irrigation history, alerts, and settings.

    Uses Firebase Realtime Database when `FIREBASE_CREDENTIALS_PATH` and
    `FIREBASE_DATABASE_URL` are valid, and falls back to a local JSON store
    so the application runs seamlessly offline or during hardware setup.
    """

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._firebase_ready = False
        self._db_ref = None
        self._store_path: Path = Config.DATA_DIR / "local_store.json"
        Config.DATA_DIR.mkdir(parents=True, exist_ok=True)
        self._init_local_store()
        self._init_firebase()

    def _init_firebase(self) -> None:
        cred_path = Config.FIREBASE_CREDENTIALS_PATH
        db_url = Config.FIREBASE_DATABASE_URL
        if not cred_path or not db_url:
            logger.info("Firebase credentials not set; using local JSON store at %s", self._store_path)
            return
        if not os.path.exists(cred_path):
            logger.warning("Firebase credentials file not found at %s; using local JSON store", cred_path)
            return
        try:
            import firebase_admin
            from firebase_admin import credentials, db

            if not firebase_admin._apps:
                cred = credentials.Certificate(cred_path)
                firebase_admin.initialize_app(cred, {"databaseURL": db_url})
            self._db_ref = db.reference("solar_awh_twin")
            self._firebase_ready = True
            logger.info("Connected to Firebase Realtime Database: %s", db_url)
        except Exception as exc:
            logger.error("Firebase initialization failed (%s); using local JSON store", exc)
            self._firebase_ready = False

    def _init_local_store(self) -> None:
        if not self._store_path.exists():
            initial = {
                "config": dict(DEFAULT_CONFIG),
                "pump": {
                    "is_on": False,
                    "requested_state": False,
                    "confirmed_hardware_state": False,
                    "mode": "auto",
                    "last_changed_at": utc_now_iso(),
                    "last_reason": "System initialized in standby",
                    "blocked_reason": None,
                    "flow_rate_lpm": 0.0,
                },
                "latest_hardware": None,
                "latest_simulation": None,
                "history": [],
                "irrigation_history": [],
                "alerts": [],
            }
            self._write_local(initial)

    def _read_local(self) -> dict[str, Any]:
        with self._lock:
            try:
                with open(self._store_path, "r", encoding="utf-8") as fh:
                    return json.load(fh)
            except Exception:
                self._init_local_store()
                with open(self._store_path, "r", encoding="utf-8") as fh:
                    return json.load(fh)

    def _write_local(self, data: dict[str, Any]) -> None:
        with self._lock:
            tmp = self._store_path.with_suffix(".tmp")
            with open(tmp, "w", encoding="utf-8") as fh:
                json.dump(data, fh, indent=2)
            os.replace(tmp, self._store_path)

    def _fb_set(self, path: str, payload: Any) -> None:
        if not self._firebase_ready or self._db_ref is None:
            return
        try:
            self._db_ref.child(path).set(payload)
        except Exception as exc:
            logger.warning("Firebase set failed for %s: %s", path, exc)

    def _fb_push(self, path: str, payload: Any) -> None:
        if not self._firebase_ready or self._db_ref is None:
            return
        try:
            self._db_ref.child(path).push(payload)
        except Exception as exc:
            logger.warning("Firebase push failed for %s: %s", path, exc)

    @property
    def is_firebase_connected(self) -> bool:
        return self._firebase_ready

    # ── Config ──────────────────────────────────────────────────────────
    def get_config(self) -> dict[str, Any]:
        with self._lock:
            store = self._read_local()
            cfg = dict(DEFAULT_CONFIG)
            cfg.update(store.get("config", {}))
            return cfg

    def update_config(self, updates: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            store = self._read_local()
            cfg = dict(DEFAULT_CONFIG)
            cfg.update(store.get("config", {}))
            for k, v in updates.items():
                if k in DEFAULT_CONFIG and v is not None:
                    cfg[k] = v
            store["config"] = cfg
            self._write_local(store)
            self._fb_set("config", cfg)
            return cfg

    # ── Sensor Readings ─────────────────────────────────────────────────
    def save_reading(self, reading: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            store = self._read_local()
            source = reading.get("data_source", "SIMULATION")
            if source == "HARDWARE_ESP32":
                store["latest_hardware"] = reading
                self._fb_set("latest_hardware", reading)
            else:
                store["latest_simulation"] = reading
                self._fb_set("latest_simulation", reading)

            history = store.get("history", [])
            history.append(reading)
            if len(history) > 500:
                history = history[-500:]
            store["history"] = history
            self._write_local(store)
            self._fb_push("telemetry_history", reading)
            return reading

    def get_latest_reading(self, mode: str) -> Optional[dict[str, Any]]:
        with self._lock:
            store = self._read_local()
            if mode == "hardware":
                return store.get("latest_hardware")
            return store.get("latest_simulation")

    def get_history(self, limit: int = 100, data_source: Optional[str] = None) -> list[dict[str, Any]]:
        with self._lock:
            store = self._read_local()
            items = store.get("history", [])
            if data_source:
                items = [r for r in items if r.get("data_source") == data_source]
            return items[-limit:]

    # ── Pump & Irrigation ───────────────────────────────────────────────
    def get_pump_state(self) -> dict[str, Any]:
        with self._lock:
            store = self._read_local()
            return dict(store.get("pump", {}))

    def set_pump_state(self, updates: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            store = self._read_local()
            pump = dict(store.get("pump", {}))
            pump.update(updates)
            store["pump"] = pump
            self._write_local(store)
            self._fb_set("pump_state", pump)
            return pump

    def add_irrigation_event(self, event: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            store = self._read_local()
            entry = {"id": str(uuid.uuid4())[:8], "timestamp": utc_now_iso(), **event}
            hist = store.get("irrigation_history", [])
            hist.append(entry)
            if len(hist) > 200:
                hist = hist[-200:]
            store["irrigation_history"] = hist
            self._write_local(store)
            self._fb_push("irrigation_history", entry)
            return entry

    def get_irrigation_history(self, limit: int = 50) -> list[dict[str, Any]]:
        with self._lock:
            store = self._read_local()
            return list(reversed(store.get("irrigation_history", [])[-limit:]))

    # ── Alerts ──────────────────────────────────────────────────────────
    def get_alerts(self, include_acknowledged: bool = True) -> list[dict[str, Any]]:
        with self._lock:
            store = self._read_local()
            alerts = store.get("alerts", [])
            if not include_acknowledged:
                alerts = [a for a in alerts if not a.get("acknowledged")]
            return list(reversed(alerts))

    def add_alert_if_new(self, alert_type: str, severity: str, title: str, message: str, metric_value: Optional[float] = None) -> Optional[dict[str, Any]]:
        with self._lock:
            store = self._read_local()
            alerts = store.get("alerts", [])
            # Avoid duplicate active alert of the same type
            for existing in alerts:
                if existing.get("alert_type") == alert_type and not existing.get("acknowledged"):
                    existing["message"] = message
                    existing["metric_value"] = metric_value
                    existing["updated_at"] = utc_now_iso()
                    self._write_local(store)
                    return None
            new_alert = {
                "id": str(uuid.uuid4())[:8],
                "alert_type": alert_type,
                "severity": severity,  # "critical" | "warning" | "info"
                "title": title,
                "message": message,
                "metric_value": metric_value,
                "acknowledged": False,
                "created_at": utc_now_iso(),
                "updated_at": utc_now_iso(),
            }
            alerts.append(new_alert)
            if len(alerts) > 150:
                alerts = alerts[-150:]
            store["alerts"] = alerts
            self._write_local(store)
            self._fb_push("alerts", new_alert)
            return new_alert

    def acknowledge_alert(self, alert_id: str) -> Optional[dict[str, Any]]:
        with self._lock:
            store = self._read_local()
            for alert in store.get("alerts", []):
                if alert.get("id") == alert_id:
                    alert["acknowledged"] = True
                    alert["acknowledged_at"] = utc_now_iso()
                    self._write_local(store)
                    self._fb_set("alerts", store["alerts"])
                    return alert
            return None

    def clear_acknowledged_alerts(self) -> int:
        with self._lock:
            store = self._read_local()
            before = len(store.get("alerts", []))
            store["alerts"] = [a for a in store.get("alerts", []) if not a.get("acknowledged")]
            self._write_local(store)
            return before - len(store["alerts"])


firebase_service = FirebaseService()
