"""AI prediction endpoints backed by Scikit-learn regression models."""
from __future__ import annotations

from flask import Blueprint, jsonify, request
from app.ai.predictor import ai_predictor
from app.services.firebase_service import firebase_service
from app.services.simulation_service import simulation_service

predictions_bp = Blueprint("predictions", __name__, url_prefix="/api/predictions")


@predictions_bp.get("")
def get_predictions():
    try:
        cfg = firebase_service.get_config()
        mode = cfg.get("data_mode", "simulation")
        latest = firebase_service.get_latest_reading(mode)
        if latest is None and mode == "simulation":
            latest = simulation_service.step()
        if latest is None:
            return jsonify({
                "error": "No hardware sensor data available yet for prediction. Switch to Simulation Mode or connect ESP32.",
            }), 404
        return jsonify(ai_predictor.predict(latest, cfg))
    except Exception as exc:
        return jsonify({"error": f"Failed to generate AI predictions: {exc}"}), 500


@predictions_bp.post("/custom")
def predict_custom():
    try:
        body = request.get_json(silent=True) or {}
        cfg = firebase_service.get_config()
        synthetic_input = {
            "data_source": "WHAT_IF_SCENARIO",
            "temperature_c": float(body.get("temperature_c", 30.0)),
            "humidity_pct": float(body.get("humidity_pct", 68.0)),
            "soil_moisture_pct": float(body.get("soil_moisture_pct", 38.0)),
            "solar_power_w": float(body.get("solar_power_w", 110.0)),
            "battery_level_pct": float(body.get("battery_level_pct", 75.0)),
            "water_tank_liters": float(body.get("water_tank_liters", 25.0)),
        }
        return jsonify(ai_predictor.predict(synthetic_input, cfg))
    except Exception as exc:
        return jsonify({"error": f"Custom What-If prediction failed: {exc}"}), 500


@predictions_bp.post("/retrain")
def retrain_models():
    metrics = ai_predictor.retrain()
    return jsonify({"status": "retrained", "metrics": metrics})
