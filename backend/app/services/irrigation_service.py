"""Safe automatic and manual irrigation controller + ESP32 telemetry processor."""
from __future__ import annotations

import math
from typing import Any, Optional

from app.services.alert_service import evaluate_alerts
from app.services.firebase_service import firebase_service, utc_now_iso
from app.services.mqtt_service import mqtt_service


class IrrigationService:
    """Manages pump state, safety interlocks, hardware ACKs, and auto-irrigation."""

    def get_status(self) -> dict[str, Any]:
        cfg = firebase_service.get_config()
        pump = firebase_service.get_pump_state()
        mode = cfg.get("data_mode", "simulation")
        latest = firebase_service.get_latest_reading(mode)
        tank_pct = float(latest.get("tank_level_pct", 0.0)) if latest else 0.0
        battery_pct = float(latest.get("battery_level_pct", 0.0)) if latest else 0.0
        crit_water = float(cfg.get("critical_water_threshold", 8.0))

        return {
            **pump,
            "mode": cfg.get("irrigation_mode", "auto"),
            "data_mode": mode,
            "water_available": tank_pct > crit_water,
            "battery_ok": battery_pct > 15.0 if latest else False,
            "tank_level_pct": tank_pct,
            "battery_level_pct": battery_pct,
            "soil_moisture_pct": float(latest.get("soil_moisture_pct", 0.0)) if latest else None,
            "soil_moisture_min": float(cfg.get("soil_moisture_min", 35.0)),
            "soil_moisture_target": float(cfg.get("soil_moisture_target", 62.0)),
        }

    def set_mode(self, irrigation_mode: str) -> dict[str, Any]:
        if irrigation_mode not in ("auto", "manual"):
            raise ValueError("irrigation_mode must be 'auto' or 'manual'")
        firebase_service.update_config({"irrigation_mode": irrigation_mode})
        pump = firebase_service.set_pump_state({"mode": irrigation_mode})
        firebase_service.add_irrigation_event({
            "action": "MODE_CHANGE",
            "mode": irrigation_mode,
            "pump_on": pump.get("is_on", False),
            "reason": f"Switched irrigation controller to {irrigation_mode.upper()} mode",
            "data_source": firebase_service.get_config().get("data_mode", "simulation").upper(),
        })
        return self.get_status()

    def control_pump(self, desired_on: bool, reason: str = "Manual user command") -> dict[str, Any]:
        cfg = firebase_service.get_config()
        data_mode = cfg.get("data_mode", "simulation")
        latest = firebase_service.get_latest_reading(data_mode)
        device_id = cfg.get("esp32_device_id", "esp32-awh-01")
        flow_lpm = float(cfg.get("pump_flow_rate_lpm", 2.5))

        if desired_on:
            if latest is None:
                blocked = "No sensor telemetry available to verify tank water level"
                firebase_service.set_pump_state({"blocked_reason": blocked})
                return {"ok": False, "error": blocked, "status": self.get_status()}

            tank_pct = float(latest.get("tank_level_pct", 0.0))
            battery_pct = float(latest.get("battery_level_pct", 0.0))
            crit_water = float(cfg.get("critical_water_threshold", 8.0))

            if tank_pct <= crit_water:
                blocked = f"Safety interlock: tank level ({tank_pct:.1f}%) is at or below critical minimum ({crit_water:.0f}%)"
                firebase_service.set_pump_state({"is_on": False, "requested_state": False, "blocked_reason": blocked})
                firebase_service.add_irrigation_event({
                    "action": "SAFETY_BLOCK",
                    "mode": cfg.get("irrigation_mode", "manual"),
                    "pump_on": False,
                    "reason": blocked,
                    "data_source": data_mode.upper(),
                })
                return {"ok": False, "error": blocked, "status": self.get_status()}

            if battery_pct <= 12.0:
                blocked = f"Safety interlock: battery reserve ({battery_pct:.1f}%) is too low for pump startup"
                firebase_service.set_pump_state({"is_on": False, "requested_state": False, "blocked_reason": blocked})
                firebase_service.add_irrigation_event({
                    "action": "SAFETY_BLOCK",
                    "mode": cfg.get("irrigation_mode", "manual"),
                    "pump_on": False,
                    "reason": blocked,
                    "data_source": data_mode.upper(),
                })
                return {"ok": False, "error": blocked, "status": self.get_status()}

        is_sim = data_mode != "hardware"
        pump_updates: dict[str, Any] = {
            "is_on": desired_on,
            "requested_state": desired_on,
            "confirmed_hardware_state": desired_on if is_sim else firebase_service.get_pump_state().get("confirmed_hardware_state", False),
            "hardware_ack_pending": not is_sim,
            "last_changed_at": utc_now_iso(),
            "last_reason": reason,
            "blocked_reason": None,
            "flow_rate_lpm": flow_lpm if desired_on else 0.0,
        }
        firebase_service.set_pump_state(pump_updates)

        if not is_sim:
            mqtt_service.publish_pump_command(device_id, desired_on, cfg.get("irrigation_mode", "manual"))

        firebase_service.add_irrigation_event({
            "action": "PUMP_ON" if desired_on else "PUMP_OFF",
            "mode": cfg.get("irrigation_mode", "manual"),
            "pump_on": desired_on,
            "soil_moisture_pct": latest.get("soil_moisture_pct") if latest else None,
            "tank_level_pct": latest.get("tank_level_pct") if latest else None,
            "reason": reason,
            "confirmed": is_sim,
            "data_source": data_mode.upper(),
        })
        return {"ok": True, "status": self.get_status()}

    def confirm_hardware_ack(self, hardware_pump_on: bool, device_id: str = "esp32") -> dict[str, Any]:
        cfg = firebase_service.get_config()
        flow_lpm = float(cfg.get("pump_flow_rate_lpm", 2.5))
        pump = firebase_service.set_pump_state({
            "confirmed_hardware_state": hardware_pump_on,
            "is_on": hardware_pump_on,
            "hardware_ack_pending": False,
            "last_ack_at": utc_now_iso(),
            "ack_device_id": device_id,
            "flow_rate_lpm": flow_lpm if hardware_pump_on else 0.0,
        })
        return pump

    def evaluate_automatic_control(self, reading: dict[str, Any], is_simulation: bool = True) -> None:
        cfg = firebase_service.get_config()
        if cfg.get("irrigation_mode", "auto") != "auto":
            return

        pump = firebase_service.get_pump_state()
        pump_on = bool(pump.get("is_on", False))
        soil = float(reading.get("soil_moisture_pct", 50.0))
        tank_pct = float(reading.get("tank_level_pct", 0.0))
        battery_pct = float(reading.get("battery_level_pct", 0.0))

        soil_min = float(cfg.get("soil_moisture_min", 35.0))
        soil_target = float(cfg.get("soil_moisture_target", 62.0))
        low_water = float(cfg.get("low_water_threshold", 15.0))
        crit_water = float(cfg.get("critical_water_threshold", 8.0))

        if not pump_on:
            if soil < soil_min:
                if tank_pct >= low_water and battery_pct >= 20.0:
                    self.control_pump(
                        True,
                        reason=f"Auto-irrigation started: soil {soil:.1f}% < min {soil_min:.0f}% (tank {tank_pct:.1f}%)",
                    )
                else:
                    reason = (
                        f"Auto-irrigation deferred: tank {tank_pct:.1f}% < {low_water:.0f}%"
                        if tank_pct < low_water
                        else f"Auto-irrigation deferred: battery {battery_pct:.1f}% < 20%"
                    )
                    firebase_service.set_pump_state({"blocked_reason": reason})
        else:
            if soil >= soil_target:
                self.control_pump(
                    False,
                    reason=f"Auto-irrigation completed: soil reached target {soil:.1f}% (>= {soil_target:.0f}%)",
                )
            elif tank_pct <= crit_water:
                self.control_pump(
                    False,
                    reason=f"Auto-irrigation safety cutoff: tank reserve low ({tank_pct:.1f}%)",
                )
            elif battery_pct <= 15.0:
                self.control_pump(
                    False,
                    reason=f"Auto-irrigation safety cutoff: battery reserve low ({battery_pct:.1f}%)",
                )


irrigation_service = IrrigationService()


def _dew_point_c(temp_c: float, rh_pct: float) -> float:
    a, b = 17.27, 237.7
    rh = max(1.0, min(100.0, rh_pct))
    alpha = ((a * temp_c) / (b + temp_c)) + math.log(rh / 100.0)
    return round((b * alpha) / (a - alpha), 1)


def process_hardware_telemetry(payload: dict[str, Any]) -> dict[str, Any]:
    """Validate, enrich, and store real ESP32 sensor telemetry."""
    cfg = firebase_service.get_config()
    tank_cap = float(cfg.get("tank_capacity_liters", 50.0))

    temp_c = float(payload.get("temperature_c", 0.0))
    humidity_pct = float(payload.get("humidity_pct", 0.0))
    soil_pct = float(payload.get("soil_moisture_pct", 0.0))
    solar_w = float(payload.get("solar_power_w", 0.0))
    battery_pct = float(payload.get("battery_level_pct", 0.0))
    tank_liters = payload.get("water_tank_liters")
    tank_pct = payload.get("tank_level_pct")

    if tank_liters is None and tank_pct is not None:
        tank_pct = float(tank_pct)
        tank_liters = round((tank_pct / 100.0) * tank_cap, 2)
    elif tank_liters is not None and tank_pct is None:
        tank_liters = float(tank_liters)
        tank_pct = round(min(100.0, max(0.0, (tank_liters / tank_cap) * 100.0)), 1)
    else:
        tank_liters = float(tank_liters or 0.0)
        tank_pct = float(tank_pct or 0.0)

    reading = {
        "timestamp": payload.get("timestamp") or utc_now_iso(),
        "device_id": str(payload.get("device_id") or cfg.get("esp32_device_id", "esp32-awh-01")),
        "data_source": "HARDWARE_ESP32",
        "is_hardware_data": True,
        "temperature_c": round(temp_c, 2),
        "humidity_pct": round(humidity_pct, 2),
        "dew_point_c": _dew_point_c(temp_c, humidity_pct),
        "soil_moisture_pct": round(soil_pct, 2),
        "solar_power_w": round(solar_w, 2),
        "battery_level_pct": round(battery_pct, 2),
        "water_collected_liters": round(float(payload.get("water_collected_liters", 0.0)), 3),
        "water_tank_liters": round(tank_liters, 2),
        "tank_capacity_liters": tank_cap,
        "tank_level_pct": round(tank_pct, 1),
        "awh_rate_lph": round(float(payload.get("awh_rate_lph", 0.0)), 3),
        "awh_active": bool(payload.get("awh_active", solar_w > 20.0)),
        "condenser_temp_c": round(float(payload.get("condenser_temp_c", temp_c)), 1),
        "pump_on": bool(payload.get("pump_on", False)),
        "irrigation_mode": cfg.get("irrigation_mode", "auto"),
    }

    firebase_service.save_reading(reading)
    if "pump_on" in payload:
        irrigation_service.confirm_hardware_ack(bool(payload["pump_on"]), reading["device_id"])

    alerts = evaluate_alerts(reading, cfg)
    irrigation_service.evaluate_automatic_control(reading, is_simulation=False)
    pump = irrigation_service.get_status()
    return {"reading": reading, "pump": pump, "alerts_created": alerts}
