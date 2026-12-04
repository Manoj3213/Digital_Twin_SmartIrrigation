"""Physics-inspired Simulation Mode for demonstration & testing.

All readings produced here are explicitly marked `data_source: "SIMULATION"`
and `is_hardware_data: false` so they are never mistaken for real ESP32 telemetry.
"""
from __future__ import annotations

import math
import random
import threading
from datetime import datetime, timedelta, timezone
from typing import Any

from app.services.firebase_service import firebase_service, utc_now_iso


class SimulationService:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._state: dict[str, Any] = {
            "sim_hour": 10.5,
            "temperature_c": 29.4,
            "humidity_pct": 68.0,
            "soil_moisture_pct": 44.0,
            "solar_power_w": 112.0,
            "battery_level_pct": 78.0,
            "tank_liters": 28.5,
            "water_collected_today_l": 4.2,
            "condenser_temp_c": 9.8,
            "awh_active": True,
            "scenario": "normal",
        }
        self._seed_initial_history_if_empty()

    def _seed_initial_history_if_empty(self) -> None:
        """Seed 24 simulated historical checkpoints on fresh install so charts render immediately."""
        existing = firebase_service.get_history(limit=5, data_source="SIMULATION")
        if existing:
            latest = firebase_service.get_latest_reading("simulation")
            if latest:
                self._state["temperature_c"] = latest.get("temperature_c", 29.4)
                self._state["humidity_pct"] = latest.get("humidity_pct", 68.0)
                self._state["soil_moisture_pct"] = latest.get("soil_moisture_pct", 44.0)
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
        soil = 48.0

        for i in range(24):
            ts = (now - timedelta(hours=23 - i)).isoformat()
            hour = (now - timedelta(hours=23 - i)).hour
            solar_factor = max(0.0, math.sin(((hour - 6) / 12.0) * math.pi)) if 6 <= hour <= 18 else 0.0
            solar_w = round(solar_factor * 142.0 + (random.uniform(-4, 4) if solar_factor > 0 else 0.0), 1)
            temp_c = round(23.5 + 9.0 * solar_factor + random.uniform(-0.5, 0.5), 1)
            hum_pct = round(max(38.0, min(88.0, 80.0 - 22.0 * solar_factor + random.uniform(-2, 2))), 1)
            dew_point = self._dew_point(temp_c, hum_pct)
            awh_on = solar_w > 25.0 and battery > 25.0
            harvest_lph = round(max(0.0, (hum_pct - 35.0) * 0.012 * (0.4 + 0.6 * solar_factor)), 3) if awh_on else 0.0
            collected = round(collected + harvest_lph, 2)
            tank_l = round(min(tank_cap, tank_l + harvest_lph), 2)
            battery = round(max(22.0, min(98.0, battery + (solar_w - 45.0) * 0.06)), 1)
            soil = round(max(24.0, soil - (0.6 + 0.8 * solar_factor)), 1)

            reading = {
                "timestamp": ts,
                "device_id": "SIMULATOR-VIRTUAL-ESP32",
                "data_source": "SIMULATION",
                "is_hardware_data": False,
                "temperature_c": temp_c,
                "humidity_pct": hum_pct,
                "dew_point_c": round(dew_point, 1),
                "soil_moisture_pct": soil,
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
            "soil_moisture_pct": soil,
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

    def apply_scenario(self, scenario: str) -> dict[str, Any]:
        with self._lock:
            self._state["scenario"] = scenario
            if scenario == "arid_day":
                self._state.update({"temperature_c": 37.8, "humidity_pct": 34.0, "soil_moisture_pct": 28.0, "solar_power_w": 138.0})
            elif scenario == "high_humidity_harvest":
                self._state.update({"temperature_c": 26.5, "humidity_pct": 86.0, "soil_moisture_pct": 48.0, "solar_power_w": 124.0, "battery_level_pct": 85.0})
            elif scenario == "low_battery":
                self._state.update({"battery_level_pct": 14.0, "solar_power_w": 12.0})
            elif scenario == "critical_dry_soil":
                self._state.update({"soil_moisture_pct": 19.0, "tank_liters": 32.0})
            elif scenario == "low_tank":
                self._state.update({"tank_liters": 3.2, "soil_moisture_pct": 30.0})
            else:
                self._state.update({"scenario": "normal", "temperature_c": 29.2, "humidity_pct": 69.0, "soil_moisture_pct": 46.0, "solar_power_w": 115.0, "battery_level_pct": 76.0, "tank_liters": 26.0})
        return self.step()

    def step(self) -> dict[str, Any]:
        """Advance simulation by one tick (~5 simulated minutes) and persist reading."""
        from app.services.irrigation_service import irrigation_service
        from app.services.alert_service import evaluate_alerts

        cfg = firebase_service.get_config()
        pump = firebase_service.get_pump_state()
        tank_cap = float(cfg.get("tank_capacity_liters", 50.0))
        rated_w = float(cfg.get("solar_rated_watts", 150.0))
        flow_lpm = float(cfg.get("pump_flow_rate_lpm", 2.5))

        with self._lock:
            s = self._state
            s["sim_hour"] = (s["sim_hour"] + 0.15) % 24.0
            h = s["sim_hour"]
            scenario = s["scenario"]

            # Diurnal baseline unless overridden by stress scenario
            solar_curve = max(0.0, math.sin(((h - 6.0) / 12.0) * math.pi)) if 6.0 <= h <= 18.0 else 0.0
            if scenario == "low_battery":
                s["solar_power_w"] = round(max(0.0, 10.0 + random.uniform(-2, 3)), 1)
            else:
                s["solar_power_w"] = round(max(0.0, rated_w * solar_curve + random.uniform(-3.5, 3.5)), 1)

            if scenario not in ("arid_day", "high_humidity_harvest"):
                s["temperature_c"] = round(23.0 + 9.5 * solar_curve + random.uniform(-0.3, 0.3), 1)
                s["humidity_pct"] = round(max(32.0, min(92.0, 78.0 - 18.0 * solar_curve + random.uniform(-1.2, 1.2))), 1)
            else:
                s["temperature_c"] = round(s["temperature_c"] + random.uniform(-0.2, 0.2), 1)
                s["humidity_pct"] = round(max(25.0, min(95.0, s["humidity_pct"] + random.uniform(-0.8, 0.8))), 1)

            dew_point = self._dew_point(s["temperature_c"], s["humidity_pct"])
            awh_enabled = bool(cfg.get("awh_enabled", True))
            awh_active = awh_enabled and (s["solar_power_w"] > 20.0 or s["battery_level_pct"] > 30.0) and (s["tank_liters"] < tank_cap)

            # Peltier condensation yield (L/h) scales with humidity excess above 32% & solar availability
            if awh_active and s["humidity_pct"] > 32.0:
                eff = 0.55 + 0.45 * min(1.0, s["solar_power_w"] / rated_w)
                awh_rate_lph = round(max(0.05, (s["humidity_pct"] - 30.0) * 0.015 * eff), 3)
            else:
                awh_rate_lph = 0.0

            tick_hours = 0.08  # ~5 simulated min per tick
            harvested_l = awh_rate_lph * tick_hours
            s["water_collected_today_l"] = round(s["water_collected_today_l"] + harvested_l, 3)
            s["tank_liters"] = round(min(tank_cap, s["tank_liters"] + harvested_l), 2)

            # Pump consumption & soil moisture dynamics
            pump_on = bool(pump.get("is_on", False))
            if pump_on:
                used_l = min(s["tank_liters"], flow_lpm * 1.2)  # ~1.2 min irrigation burst per step
                s["tank_liters"] = round(max(0.0, s["tank_liters"] - used_l), 2)
                s["soil_moisture_pct"] = round(min(85.0, s["soil_moisture_pct"] + 4.2), 1)
            else:
                evap = 0.35 + (0.45 * max(0.0, (s["temperature_c"] - 22.0) / 18.0))
                s["soil_moisture_pct"] = round(max(12.0, s["soil_moisture_pct"] - evap), 1)

            # Battery SoC balance
            load_w = (45.0 if awh_active else 4.0) + (38.0 if pump_on else 0.0)
            net_w = s["solar_power_w"] - load_w
            s["battery_level_pct"] = round(max(5.0, min(100.0, s["battery_level_pct"] + net_w * 0.015)), 1)
            s["condenser_temp_c"] = round(dew_point - 4.0 if awh_active else s["temperature_c"], 1)
            s["awh_active"] = awh_active

            reading = {
                "timestamp": utc_now_iso(),
                "device_id": "SIMULATOR-VIRTUAL-ESP32",
                "data_source": "SIMULATION",
                "is_hardware_data": False,
                "temperature_c": s["temperature_c"],
                "humidity_pct": s["humidity_pct"],
                "dew_point_c": round(dew_point, 1),
                "soil_moisture_pct": s["soil_moisture_pct"],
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
            }

        # Run auto-irrigation logic & safety interlocks
        irrigation_service.evaluate_automatic_control(reading, is_simulation=True)
        # Re-read pump state in case auto-control toggled it
        reading["pump_on"] = firebase_service.get_pump_state().get("is_on", False)
        firebase_service.save_reading(reading)
        evaluate_alerts(reading, cfg)
        return reading


simulation_service = SimulationService()
