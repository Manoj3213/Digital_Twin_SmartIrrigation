"""Sensor telemetry, ESP32 HTTP ingestion, and Simulation Mode endpoints."""
from __future__ import annotations

from datetime import datetime, timezone
from flask import Blueprint, jsonify, request

from app.config import Config
from app.services.firebase_service import firebase_service
from app.services.irrigation_service import irrigation_service, process_hardware_telemetry
from app.services.simulation_service import simulation_service

sensors_bp = Blueprint("sensors", __name__, url_prefix="/api/sensors")


def _seconds_since(iso_ts: str | None) -> float | None:
    if not iso_ts:
        return None
    try:
        dt = datetime.fromisoformat(iso_ts.replace("Z", "+00:00"))
        return max(0.0, (datetime.now(timezone.utc) - dt).total_seconds())
    except Exception:
        return None


@sensors_bp.get("/latest")
def get_latest():
    cfg = firebase_service.get_config()
    mode = request.args.get("mode", cfg.get("data_mode", "simulation"))
    advance = request.args.get("advance", "false").lower() == "true"

    if mode == "hardware":
        latest = firebase_service.get_latest_reading("hardware")
        age = _seconds_since(latest.get("timestamp") if latest else None)
        timeout = float(cfg.get("hardware_timeout_sec", 35))
        online = age is not None and age <= timeout
        if not online and latest is not None:
            firebase_service.add_alert_if_new(
                "ESP32_OFFLINE",
                "warning",
                "ESP32 Hardware Heartbeat Stale",
                f"No telemetry received from ESP32 for {int(age)}s (timeout {int(timeout)}s).",
                age,
            )
        return jsonify({
            "data_mode": "hardware",
            "hardware_online": online,
            "seconds_since_last_reading": round(age, 1) if age is not None else None,
            "reading": latest,
            "pump": irrigation_service.get_status(),
            "message": None if online else "Waiting for real ESP32 telemetry via HTTP POST /api/sensors/ingest or MQTT.",
        })

    # Simulation mode (clearly labelled, never disguised as hardware)
    if advance:
        latest = simulation_service.step()
    else:
        latest = firebase_service.get_latest_reading("simulation") or simulation_service.step()

    return jsonify({
        "data_mode": "simulation",
        "hardware_online": False,
        "seconds_since_last_reading": 0,
        "reading": latest,
        "pump": irrigation_service.get_status(),
        "message": "Simulation mode active for demonstration and testing.",
    })


@sensors_bp.get("/history")
def get_history():
    limit = min(500, max(1, int(request.args.get("limit", "60"))))
    source = request.args.get("source")
    items = firebase_service.get_history(limit=limit, data_source=source)
    return jsonify({"count": len(items), "readings": items})


@sensors_bp.post("/ingest")
def ingest_esp32():
    if Config.ESP32_API_KEY:
        provided = request.headers.get("X-Device-Key", "")
        if provided != Config.ESP32_API_KEY:
            return jsonify({"error": "Invalid X-Device-Key"}), 401

    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"error": "JSON body required"}), 400

    result = process_hardware_telemetry(payload)
    pump = result["pump"]
    return jsonify({
        "status": "ok",
        "reading": result["reading"],
        "command": {
            "pump_on": bool(pump.get("requested_state", pump.get("is_on", False))),
            "mode": pump.get("mode", "auto"),
        },
        "alerts_created": len(result["alerts_created"]),
    })


@sensors_bp.post("/simulate/step")
def simulate_step():
    reading = simulation_service.step()
    return jsonify({"reading": reading, "pump": irrigation_service.get_status()})


@sensors_bp.post("/simulate/scenario")
def simulate_scenario():
    body = request.get_json(silent=True) or {}
    scenario = str(body.get("scenario", "normal"))
    reading = simulation_service.apply_scenario(scenario)
    return jsonify({"scenario": scenario, "reading": reading, "pump": irrigation_service.get_status()})


@sensors_bp.post("/simulated-inputs")
def set_simulated_inputs():
    """Allow manual entry of simulated non-soil environmental parameters (temp, humidity, solar, battery, tank)."""
    body = request.get_json(silent=True) or {}
    reading = simulation_service.set_manual_overrides(body)
    return jsonify({
        "status": "ok",
        "reading": reading,
        "manual_overrides": simulation_service.get_manual_overrides(),
    })
