"""Flask application factory for Solar-Powered AWH Smart Irrigation Digital Twin."""
from __future__ import annotations

import logging
from flask import Flask, jsonify
from flask_cors import CORS

from app.config import Config
from app.routes.alerts import alerts_bp
from app.routes.analytics import analytics_bp
from app.routes.auth import auth_bp
from app.routes.crop_suitability import crop_suitability_bp
from app.routes.irrigation import irrigation_bp
from app.routes.predictions import predictions_bp
from app.routes.sensors import sensors_bp
from app.routes.settings import settings_bp
from app.routes.soil_ai import soil_ai_bp
from app.services.firebase_service import firebase_service
from app.services.mqtt_service import mqtt_service

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")


def create_app() -> Flask:
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = 10 * 1024 * 1024  # 10 MB upload guard
    CORS(app, resources={
        r"/api/*": {"origins": Config.CORS_ORIGINS},
        r"/predict": {"origins": Config.CORS_ORIGINS},
        r"/history": {"origins": Config.CORS_ORIGINS},
        r"/latest": {"origins": Config.CORS_ORIGINS},
        r"/settings": {"origins": Config.CORS_ORIGINS},
    })

    app.register_blueprint(sensors_bp)
    app.register_blueprint(irrigation_bp)
    app.register_blueprint(predictions_bp)
    app.register_blueprint(alerts_bp)
    app.register_blueprint(settings_bp)
    app.register_blueprint(analytics_bp)
    app.register_blueprint(soil_ai_bp)
    app.register_blueprint(auth_bp)
    app.register_blueprint(crop_suitability_bp)

    @app.get("/api/health")
    def health():
        cfg = firebase_service.get_config()
        return jsonify({
            "status": "healthy",
            "service": "Solar-Powered AWH Digital Twin API",
            "data_mode": cfg.get("data_mode", "simulation"),
            "firebase_connected": firebase_service.is_firebase_connected,
            "mqtt_connected": mqtt_service.is_connected,
        })

    # Start optional MQTT client once when app initializes
    mqtt_service.start()
    return app
