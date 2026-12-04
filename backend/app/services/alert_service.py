"""Threshold evaluation and alert generation for Solar AWH Smart Irrigation."""
from __future__ import annotations

from typing import Any
from app.services.firebase_service import firebase_service


def evaluate_alerts(reading: dict[str, Any], cfg: dict[str, Any]) -> list[dict[str, Any]]:
    """Inspect a telemetry reading against configured thresholds and raise alerts."""
    created: list[dict[str, Any]] = []

    battery = float(reading.get("battery_level_pct", 100.0))
    tank = float(reading.get("tank_level_pct", 100.0))
    soil = float(reading.get("soil_moisture_pct", 50.0))
    temp = float(reading.get("temperature_c", 28.0))
    humidity = float(reading.get("humidity_pct", 60.0))

    low_bat = float(cfg.get("low_battery_threshold", 20.0))
    low_water = float(cfg.get("low_water_threshold", 15.0))
    crit_water = float(cfg.get("critical_water_threshold", 8.0))
    soil_min = float(cfg.get("soil_moisture_min", 35.0))

    if battery <= 15.0:
        a = firebase_service.add_alert_if_new(
            "LOW_BATTERY_CRITICAL",
            "critical",
            "Critical Battery Reserve",
            f"Battery dropped to {battery:.1f}%. Peltier AWH & pump load shedding recommended.",
            battery,
        )
        if a:
            created.append(a)
    elif battery <= low_bat:
        a = firebase_service.add_alert_if_new(
            "LOW_BATTERY",
            "warning",
            "Low Solar Battery Level",
            f"Battery SoC is {battery:.1f}% (threshold {low_bat:.0f}%).",
            battery,
        )
        if a:
            created.append(a)

    if tank <= crit_water:
        a = firebase_service.add_alert_if_new(
            "LOW_WATER_CRITICAL",
            "critical",
            "Water Tank Critically Low",
            f"Tank level at {tank:.1f}%. Pump locked to prevent dry-run damage.",
            tank,
        )
        if a:
            created.append(a)
    elif tank <= low_water:
        a = firebase_service.add_alert_if_new(
            "LOW_WATER",
            "warning",
            "Low Water Reserve",
            f"Water storage tank is at {tank:.1f}% (threshold {low_water:.0f}%).",
            tank,
        )
        if a:
            created.append(a)

    if soil <= 20.0:
        a = firebase_service.add_alert_if_new(
            "DRY_SOIL_CRITICAL",
            "critical",
            "Severe Soil Moisture Deficit",
            f"Soil moisture dropped to {soil:.1f}%. Immediate irrigation required.",
            soil,
        )
        if a:
            created.append(a)
    elif soil < soil_min:
        a = firebase_service.add_alert_if_new(
            "DRY_SOIL",
            "warning",
            "Dry Soil Threshold Reached",
            f"Soil moisture at {soil:.1f}% is below minimum {soil_min:.0f}%.",
            soil,
        )
        if a:
            created.append(a)

    if humidity < 30.0 and temp > 38.0:
        a = firebase_service.add_alert_if_new(
            "LOW_AWH_EFFICIENCY",
            "info",
            "Low Atmospheric Condensation Potential",
            f"Hot/dry air ({temp:.1f}°C, {humidity:.0f}% RH) lowers Peltier dew-point yield.",
            humidity,
        )
        if a:
            created.append(a)

    return created
