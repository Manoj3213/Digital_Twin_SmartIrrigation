"""Alert listing, acknowledgement, and cleanup endpoints."""
from __future__ import annotations

from flask import Blueprint, jsonify, request
from app.services.firebase_service import firebase_service

alerts_bp = Blueprint("alerts", __name__, url_prefix="/api/alerts")


@alerts_bp.get("")
def list_alerts():
    include_ack = request.args.get("include_acknowledged", "true").lower() == "true"
    alerts = firebase_service.get_alerts(include_acknowledged=include_ack)
    unack_count = sum(1 for a in alerts if not a.get("acknowledged"))
    return jsonify({"alerts": alerts, "unacknowledged_count": unack_count})


@alerts_bp.post("/<alert_id>/acknowledge")
def acknowledge(alert_id: str):
    updated = firebase_service.acknowledge_alert(alert_id)
    if not updated:
        return jsonify({"error": "Alert not found"}), 404
    return jsonify({"alert": updated})


@alerts_bp.post("/clear")
def clear_acknowledged():
    removed = firebase_service.clear_acknowledged_alerts()
    return jsonify({"removed": removed})
