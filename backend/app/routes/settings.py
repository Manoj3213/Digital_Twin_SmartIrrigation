"""System and sensor threshold configuration endpoints."""
from __future__ import annotations

from flask import Blueprint, jsonify, request
from app.services.firebase_service import firebase_service
from app.services.mqtt_service import mqtt_service

settings_bp = Blueprint("settings", __name__, url_prefix="/api/settings")


@settings_bp.get("")
def get_settings():
    cfg = firebase_service.get_config()
    return jsonify({
        "config": cfg,
        "integrations": {
            "firebase_connected": firebase_service.is_firebase_connected,
            "mqtt_connected": mqtt_service.is_connected,
            "http_ingestion_endpoint": "/api/sensors/ingest",
        },
    })


@settings_bp.put("")
def update_settings():
    body = request.get_json(silent=True) or {}
    cfg = firebase_service.update_config(body)
    return jsonify({"config": cfg})
