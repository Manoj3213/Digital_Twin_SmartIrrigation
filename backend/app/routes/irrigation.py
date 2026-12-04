"""Irrigation control, safety interlock, hardware ACK, and history endpoints."""
from __future__ import annotations

from flask import Blueprint, jsonify, request
from app.services.firebase_service import firebase_service
from app.services.irrigation_service import irrigation_service

irrigation_bp = Blueprint("irrigation", __name__, url_prefix="/api/irrigation")


@irrigation_bp.get("/status")
def get_irrigation_status():
    return jsonify(irrigation_service.get_status())


@irrigation_bp.post("/control")
def control_pump():
    body = request.get_json(silent=True) or {}
    if "pump_on" not in body:
        return jsonify({"error": "pump_on boolean is required"}), 400
    desired_on = bool(body["pump_on"])
    reason = str(body.get("reason") or ("Manual pump ON" if desired_on else "Manual pump OFF"))
    result = irrigation_service.control_pump(desired_on, reason=reason)
    status_code = 200 if result.get("ok") else 409
    return jsonify(result), status_code


@irrigation_bp.post("/mode")
def set_irrigation_mode():
    body = request.get_json(silent=True) or {}
    mode = str(body.get("mode", "")).lower()
    if mode not in ("auto", "manual"):
        return jsonify({"error": "mode must be 'auto' or 'manual'"}), 400
    status = irrigation_service.set_mode(mode)
    return jsonify({"status": status})


@irrigation_bp.post("/ack")
def hardware_ack():
    body = request.get_json(silent=True) or {}
    pump_on = bool(body.get("pump_on", False))
    device_id = str(body.get("device_id", "esp32-awh-01"))
    pump = irrigation_service.confirm_hardware_ack(pump_on, device_id)
    return jsonify({"status": "acknowledged", "pump": pump})


@irrigation_bp.get("/history")
def get_irrigation_history():
    limit = min(200, max(1, int(request.args.get("limit", "50"))))
    items = firebase_service.get_irrigation_history(limit=limit)
    return jsonify({"count": len(items), "events": items})
