"""Application configuration loaded from environment variables."""
from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


class Config:
    FLASK_ENV: str = os.getenv("FLASK_ENV", "development")
    PORT: int = int(os.getenv("PORT", "5000"))
    CORS_ORIGINS: list[str] = [
        o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()
    ]

    DEFAULT_DATA_MODE: str = os.getenv("DEFAULT_DATA_MODE", "simulation")
    HARDWARE_TIMEOUT_SECONDS: int = int(os.getenv("HARDWARE_TIMEOUT_SECONDS", "35"))

    FIREBASE_CREDENTIALS_PATH: str = os.getenv("FIREBASE_CREDENTIALS_PATH", "")
    FIREBASE_DATABASE_URL: str = os.getenv("FIREBASE_DATABASE_URL", "")

    MQTT_BROKER_HOST: str = os.getenv("MQTT_BROKER_HOST", "")
    MQTT_BROKER_PORT: int = int(os.getenv("MQTT_BROKER_PORT", "1883"))
    MQTT_USERNAME: str = os.getenv("MQTT_USERNAME", "")
    MQTT_PASSWORD: str = os.getenv("MQTT_PASSWORD", "")
    MQTT_TOPIC_PREFIX: str = os.getenv("MQTT_TOPIC_PREFIX", "solar_awh/esp32")

    ESP32_API_KEY: str = os.getenv("ESP32_API_KEY", "")

    TANK_CAPACITY_LITERS: float = float(os.getenv("TANK_CAPACITY_LITERS", "50.0"))
    SOLAR_RATED_WATTS: float = float(os.getenv("SOLAR_RATED_WATTS", "150.0"))
    BATTERY_CAPACITY_WH: float = float(os.getenv("BATTERY_CAPACITY_WH", "600.0"))
    PUMP_FLOW_RATE_LPM: float = float(os.getenv("PUMP_FLOW_RATE_LPM", "2.5"))

    DATA_DIR: Path = BASE_DIR / "data"
    AI_MODEL_DIR: Path = Path(__file__).resolve().parent / "ai" / "models"
