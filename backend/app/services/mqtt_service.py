"""MQTT client for ESP32 sensor telemetry & pump command publishing.

Adapted from the reference agri-digital-twin MQTT client pattern.
"""
from __future__ import annotations

import json
import logging
import threading
from typing import Optional

from app.config import Config
from app.services.firebase_service import firebase_service, utc_now_iso

logger = logging.getLogger("solar_awh.mqtt")


class MQTTService:
    def __init__(self) -> None:
        self._client = None
        self._connected = False
        self._lock = threading.Lock()
        self._prefix = Config.MQTT_TOPIC_PREFIX.rstrip("/")

    @property
    def is_connected(self) -> bool:
        return self._connected

    def start(self) -> None:
        if not Config.MQTT_BROKER_HOST:
            logger.info("MQTT_BROKER_HOST blank — MQTT disabled (ESP32 HTTP REST ingestion remains active)")
            return
        try:
            import paho.mqtt.client as mqtt

            client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id="solar-awh-flask-twin")
            if Config.MQTT_USERNAME:
                client.username_pw_set(Config.MQTT_USERNAME, Config.MQTT_PASSWORD)
            client.on_connect = self._on_connect
            client.on_disconnect = self._on_disconnect
            client.on_message = self._on_message
            client.connect(Config.MQTT_BROKER_HOST, Config.MQTT_BROKER_PORT, keepalive=60)
            client.loop_start()
            self._client = client
        except Exception as exc:
            logger.error("Failed to start MQTT client: %s", exc)

    def stop(self) -> None:
        if self._client is not None:
            try:
                self._client.loop_stop()
                self._client.disconnect()
            except Exception:
                pass
            self._client = None
            self._connected = False

    def publish_pump_command(self, device_id: str, pump_on: bool, mode: str) -> bool:
        if not self._client or not self._connected:
            return False
        topic = f"{self._prefix}/{device_id}/command"
        payload = json.dumps({"pump_on": pump_on, "mode": mode, "timestamp": utc_now_iso()})
        try:
            self._client.publish(topic, payload, qos=1)
            return True
        except Exception as exc:
            logger.warning("MQTT publish failed: %s", exc)
            return False

    def _on_connect(self, client, userdata, flags, reason_code, properties=None) -> None:
        self._connected = True
        client.subscribe(f"{self._prefix}/+/telemetry", qos=1)
        client.subscribe(f"{self._prefix}/+/pump_ack", qos=1)
        logger.info("MQTT connected and subscribed to %s/+/(telemetry|pump_ack)", self._prefix)

    def _on_disconnect(self, client, userdata, flags, reason_code, properties=None) -> None:
        self._connected = False
        logger.warning("MQTT disconnected (code=%s)", reason_code)

    def _on_message(self, client, userdata, msg) -> None:
        try:
            payload = json.loads(msg.payload.decode("utf-8"))
        except Exception as exc:
            logger.warning("Invalid JSON on MQTT topic %s: %s", msg.topic, exc)
            return

        if msg.topic.endswith("/telemetry"):
            from app.services.irrigation_service import process_hardware_telemetry
            process_hardware_telemetry(payload)
        elif msg.topic.endswith("/pump_ack"):
            from app.services.irrigation_service import irrigation_service
            irrigation_service.confirm_hardware_ack(bool(payload.get("pump_on", False)), payload.get("device_id", "esp32"))


mqtt_service = MQTTService()
