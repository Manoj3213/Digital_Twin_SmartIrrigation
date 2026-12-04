"""Deterministic Simulation Mode for non-soil environmental parameters.

IMPORTANT:
- Soil moisture is NEVER randomly generated here.
- `soil_moisture_pct` and `soil_condition` come strictly from the latest
  AI soil image analysis stored in SQLite (`soil_analysis`), or remain `None`
  until a soil image is analyzed.
- Unavailable hardware parameters (temperature, humidity, solar power,
  battery level, water collected/tank) are deterministic simulated values
  (or user-entered manual values) and are clearly marked as simulated.
"""
from __future__ import annotations

import math
import threading
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from app.services.firebase_service import firebase_service, utc_now_iso
from app.services.sqlite_service import sqlite_soil_service


class SimulationService:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._manual_overrides: dict[str, Optional[float]] = {
            "temperature_c": None,
            "humidity_pct": None,
            "solar_power_w": None,
            "battery_level_pct": None,
            "water_collected_liters": None,
            "water_tank_liters": None,
        }
        self._state: dict[str, Any] = {
            "sim_hour": 10.5,
            "temperature_c": 29.4,
            "humidity_pct": 68.0,
            "solar_power_w": 112.0,
            "battery_level_pct": 78.0,
            "tank_liters": 28.5,
            "water_collected_today_l": 4.2,
            "condenser_temp_c": 9.8,
            "awh_active": True,
            "scenario": "normal",
        }
        self._seed_initial_history_if_empty()

    def _latest_ai_soil(self) -> tuple[Optional[float], Optional[str], str, Optional[str], Optional[str]]:
        latest_ai = sqlite_soil_service.get_latest()
        if not latest_ai:
            return None, None, "NOT_ANALYZED", None, None
        return (
            latest_ai.get("moisture_percentage"),
            latest_ai.get("predicted_condition"),
            "AI_SOIL_IMAGE",
            latest_ai.get("irrigation_status"),
            latest_ai.get("analysis_timestamp"),
        )

    def _seed_initial_history_if_empty(self) -> None:
        """Seed deterministic baseline for simulated non-soil environment charts."""
        existing = firebase_service.get_history(limit=5, data_source="SIMULATION")
        if existing:
            latest = firebase_service.get_latest_reading("simulation")
            if latest:
                self._state["temperature_c"] = latest.get("temperature_c", 29.4)
                self._state["humidity_pct"] = latest.get("humidity_pct", 68.0)
                self._state["solar_power_w"] = latest.get("solar_power_w", 112.0)
                self._state["battery_level_pct"] = latest.get("battery_level_pct", 78.0)
                self._state["tank_liters"] = latest.get("water_tank_liters", 28.5)
                self._state["water_collected_today_l"] = latest.get("water_collected_liters", 4.2)
            return

        cfg = firebase_service.get_config()
        tank_cap = float(cfg.get("tank_capacity_liters", 50.0))
        now = datetime.now(timezone.utc)
        tank_l = 24.0
        collected = 1.2
        battery = 64.0
        soil_pct, soil_cond, soil_src, ai_irrig, ai_ts = self._latest_ai_soil()

        for i in range(24):
            ts = (now - timedelta(hours=23 - i)).isoformat()
            hour = (now - timedelta(hours=23 - i)).hour
            solar_factor = max(0.0, math.sin(((hour - 6) / 12.0) * math.pi)) if 6 <= hour <= 18 else 0.0
            solar_w = round(solar_factor * 142.0, 1)
            temp_c = round(23.5 + 9.0 * solar_factor, 1)
            hum_pct = round(max(38.0, min(88.0, 80.0 - 22.0 * solar_factor)), 1)
            dew_point = self._dew_point(temp_c, hum_pct)
            awh_on = solar_w > 25.0 and battery > 25.0
            harvest_lph = round(max(0.0, (hum_pct - 35.0) * 0.012 * (0.4 + 0.6 * solar_factor)), 3) if awh_on else 0.0
            collected = round(collected + harvest_lph, 2)
            tank_l = round(min(tank_cap, tank_l + harvest_lph), 2)
            battery = round(max(22.0, min(98.0, battery + (solar_w - 45.0) * 0.06)), 1)

            reading = {
                "timestamp": ts,
                "device_id": "SIMULATED-ENV-ONLY",
                "data_source": "SIMULATION",
                "is_hardware_data": False,
                "temperature_c": temp_c,
                "humidity_pct": hum_pct,
                "dew_point_c": round(dew_point, 1),
                "soil_moisture_pct": soil_pct,
                "soil_condition": soil_cond,
                "soil_moisture_source": soil_src,
                "ai_irrigation_status": ai_irrig,
                "ai_analysis_timestamp": ai_ts,
                "solar_power_w": solar_w,
                "battery_level_pct": battery,
                "water_collected_liters": collected,
                "water_tank_liters": tank_l,
                "tank_capacity_liters": tank_cap,
                "tank_level_pct": round((tank_l / tank_cap) * 100.0, 1),
                "awh_rate_lph": harvest_lph,
                "awh_active": awh_on,
                "condenser_temp_c": round(dew_point - 3.5 if awh_on else temp_c, 1),
                "pump_on": False,
                "irrigation_mode": cfg.get("irrigation_mode", "auto"),
                "scenario": "normal",
            }
            firebase_service.save_reading(reading)

        self._state.update({
            "temperature_c": temp_c,
            "humidity_pct": hum_pct,
            "solar_power_w": solar_w,
            "battery_level_pct": battery,
            "tank_liters": tank_l,
            "water_collected_today_l": collected,
        })

    @staticmethod
    def _dew_point(temp_c: float, rh_pct: float) -> float:
        a, b = 17.27, 237.7
        rh = max(1.0, min(100.0, rh_pct))
        alpha = ((a * temp_c) / (b + temp_c)) + math.log(rh / 100.0)
        return (b * alpha) / (a - alpha)

    def get_manual_overrides(self) -> dict[str, Optional[float]]:
        with self._lock:
            return dict(self._manual_overrides)

    def set_manual_overrides(self, payload: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            for key in list(self._manual_overrides.keys()):
                if key in payload:
                    val = payload[key]
                    self._manual_overrides[key] = float(val) if val not in (None, "") else None
            if self._manual_overrides["water_tank_liters"] is not None:
                self._state["tank_liters"] = self._manual_overrides["water_tank_liters"]
            if self._manual_overrides["water_collected_liters"] is not None:
                self._state["water_collected_today_l"] = self._manual_overrides["water_collected_liters"]
        return self.step()

    def apply_scenario(self, scenario: str) -> dict[str, Any]:
        with self._lock:
            self._state["scenario"] = scenario
            # Clear manual overrides when explicitly switching preset scenarios
            for k in self._manual_overrides:
                self._manual_overrides[k] = None
            if scenario == "arid_day":
                self._state.update({"temperature_c": 37.8, "humidity_pct": 34.0, "solar_power_w": 138.0})
            elif scenario == "high_humidity_harvest":
                self._state.update({"temperature_c": 26.5, "humidity_pct": 86.0, "solar_power_w": 124.0, "battery_level_pct": 85.0})
            elif scenario == "low_battery":
                self._state.update({"battery_level_pct": 14.0, "solar_power_w": 12.0})
            elif scenario == "low_tank":
                self._state.update({"tank_liters": 3.2})
            else:
                self._state.update({
                    "scenario": "normal",
                    "temperature_c": 29.2,
                    "humidity_pct": 69.0,
                    "solar_power_w": 115.0,
                    "battery_level_pct": 76.0,
                    "tank_liters": 26.0,
                })
        return self.step()

    def step(self) -> dict[str, Any]:
        """Advance deterministic simulation (non-soil parameters) and merge latest AI soil analysis."""
        from app.services.irrigation_service import irrigation_service
        from app.services.alert_service import evaluate_alerts

        cfg = firebase_service.get_config()
        pump = firebase_service.get_pump_state()
        tank_cap = float(cfg.get("tank_capacity_liters", 50.0))
        rated_w = float(cfg.get("solar_rated_watts", 150.0))
        flow_lpm = float(cfg.get("pump_flow_rate_lpm", 2.5))

        soil_pct, soil_cond, soil_src, ai_irrig, ai_ts = self._latest_ai_soil()

        with self._lock:
            s = self._state
            ov = self._manual_overrides
            s["sim_hour"] = (s["sim_hour"] + 0.15) % 24.0
            h = s["sim_hour"]
            scenario = s["scenario"]

            solar_curve = max(0.0, math.sin(((h - 6.0) / 12.0) * math.pi)) if 6.0 <= h <= 18.0 else 0.0
            if ov["solar_power_w"] is not None:
                s["solar_power_w"] = round(max(0.0, ov["solar_power_w"]), 1)
            elif scenario == "low_battery":
                s["solar_power_w"] = 10.0
            else:
                s["solar_power_w"] = round(max(0.0, rated_w * solar_curve), 1)

            if ov["temperature_c"] is not None:
                s["temperature_c"] = round(ov["temperature_c"], 1)
            elif scenario not in ("arid_day", "high_humidity_harvest"):
                s["temperature_c"] = round(23.0 + 9.5 * solar_curve, 1)

            if ov["humidity_pct"] is not None:
                s["humidity_pct"] = round(max(5.0, min(100.0, ov["humidity_pct"])), 1)
            elif scenario not in ("arid_day", "high_humidity_harvest"):
                s["humidity_pct"] = round(max(32.0, min(92.0, 78.0 - 18.0 * solar_curve)), 1)

            dew_point = self._dew_point(s["temperature_c"], s["humidity_pct"])
            awh_enabled = bool(cfg.get("awh_enabled", True))
            awh_active = awh_enabled and (s["solar_power_w"] > 20.0 or s["battery_level_pct"] > 30.0) and (s["tank_liters"] < tank_cap)

            if awh_active and s["humidity_pct"] > 32.0:
                eff = 0.55 + 0.45 * min(1.0, s["solar_power_w"] / rated_w)
                awh_rate_lph = round(max(0.05, (s["humidity_pct"] - 30.0) * 0.015 * eff), 3)
            else:
                awh_rate_lph = 0.0

            tick_hours = 0.08
            harvested_l = awh_rate_lph * tick_hours

            if ov["water_collected_liters"] is not None:
                s["water_collected_today_l"] = round(max(0.0, ov["water_collected_liters"]), 2)
            else:
                s["water_collected_today_l"] = round(s["water_collected_today_l"] + harvested_l, 3)

            if ov["water_tank_liters"] is not None:
                s["tank_liters"] = round(max(0.0, min(tank_cap, ov["water_tank_liters"])), 2)
            else:
                s["tank_liters"] = round(min(tank_cap, s["tank_liters"] + harvested_l), 2)

            pump_on = bool(pump.get("is_on", False))
            if pump_on and ov["water_tank_liters"] is None:
                used_l = min(s["tank_liters"], flow_lpm * 1.2)
                s["tank_liters"] = round(max(0.0, s["tank_liters"] - used_l), 2)

            if ov["battery_level_pct"] is not None:
                s["battery_level_pct"] = round(max(0.0, min(100.0, ov["battery_level_pct"])), 1)
            else:
                load_w = (45.0 if awh_active else 4.0) + (38.0 if pump_on else 0.0)
                net_w = s["solar_power_w"] - load_w
                s["battery_level_pct"] = round(max(5.0, min(100.0, s["battery_level_pct"] + net_w * 0.015)), 1)

            s["condenser_temp_c"] = round(dew_point - 4.0 if awh_active else s["temperature_c"], 1)
            s["awh_active"] = awh_active

            reading = {
                "timestamp": utc_now_iso(),
                "device_id": "SIMULATED-ENV-ONLY",
                "data_source": "SIMULATION",
                "is_hardware_data": False,
                "temperature_c": s["temperature_c"],
                "humidity_pct": s["humidity_pct"],
                "dew_point_c": round(dew_point, 1),
                "soil_moisture_pct": soil_pct,
                "soil_condition": soil_cond,
                "soil_moisture_source": soil_src,
                "ai_irrigation_status": ai_irrig,
                "ai_analysis_timestamp": ai_ts,
                "solar_power_w": s["solar_power_w"],
                "battery_level_pct": s["battery_level_pct"],
                "water_collected_liters": round(s["water_collected_today_l"], 2),
                "water_tank_liters": s["tank_liters"],
                "tank_capacity_liters": tank_cap,
                "tank_level_pct": round((s["tank_liters"] / tank_cap) * 100.0, 1),
                "awh_rate_lph": awh_rate_lph,
                "awh_active": awh_active,
                "condenser_temp_c": s["condenser_temp_c"],
                "pump_on": pump_on,
                "irrigation_mode": cfg.get("irrigation_mode", "auto"),
                "scenario": scenario,
                "manual_overrides": dict(ov),
            }

        irrigation_service.evaluate_automatic_control(reading, is_simulation=True)
        reading["pump_on"] = firebase_service.get_pump_state().get("is_on", False)
        firebase_service.save_reading(reading)
        evaluate_alerts(reading, cfg)
        return reading


simulation_service = SimulationService()
