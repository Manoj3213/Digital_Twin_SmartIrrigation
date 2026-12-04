"""Threshold evaluation and alert generation for Solar AWH & AI Soil Digital Twin."""
from __future__ import annotations

from typing import Any, Optional
from app.services.firebase_service import firebase_service
from app.services.soil_decision_service import compute_effective_thresholds


def evaluate_alerts(reading: dict[str, Any], cfg: dict[str, Any]) -> list[dict[str, Any]]:
    """Inspect telemetry & AI soil moisture state against configured thresholds."""
    created: list[dict[str, Any]] = []

    battery = float(reading.get("battery_level_pct", 100.0))
    tank = float(reading.get("tank_level_pct", 100.0))
    soil_raw: Optional[float] = reading.get("soil_moisture_pct")
    soil_cond: Optional[str] = reading.get("soil_condition")
    temp = float(reading.get("temperature_c", 28.0))
    humidity = float(reading.get("humidity_pct", 60.0))

    low_bat = float(cfg.get("low_battery_threshold", 20.0))
    low_water = float(cfg.get("low_water_threshold", 15.0))
    crit_water = float(cfg.get("critical_water_threshold", 8.0))
    thresholds = compute_effective_thresholds(cfg)
    soil_min = thresholds["effective_min_pct"]
    waterlog_limit = thresholds["effective_waterlogging_pct"]

    if battery <= 15.0:
        a = firebase_service.add_alert_if_new(
            "LOW_BATTERY_CRITICAL",
            "critical",
            "Critical Battery Reserve",
            f"Simulated battery dropped to {battery:.1f}%. Load shedding recommended.",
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
            f"Tank level at {tank:.1f}%. Simulated irrigation locked to prevent dry-run.",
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

    # AI Soil Condition / Moisture Alerts (never from random values)
    if soil_cond == "DRY SOIL" or (soil_raw is not None and soil_raw < soil_min):
        detail = f"{soil_raw:.1f}%" if soil_raw is not None else "DRY SOIL category"
        a = firebase_service.add_alert_if_new(
            "DRY_SOIL",
            "warning",
            "Dry Soil Warning (AI Image Analysis)",
            f"AI analysis detected {detail} for {thresholds['crop_type']} on {thresholds['soil_type']} (min {soil_min:.0f}%). Irrigation recommended.",
            soil_raw,
        )
        if a:
            created.append(a)
    elif soil_cond == "VERY WET SOIL" or (soil_raw is not None and soil_raw >= waterlog_limit):
        detail = f"{soil_raw:.1f}%" if soil_raw is not None else "VERY WET SOIL category"
        a = firebase_service.add_alert_if_new(
            "HIGH_MOISTURE_WATERLOGGING",
            "warning",
            "High Soil Moisture / Waterlogging Warning",
            f"AI analysis detected {detail} (>= {waterlog_limit:.0f}% limit). Stop simulated irrigation.",
            soil_raw,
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


def record_image_analysis_failure_alert(error_message: str) -> None:
    firebase_service.add_alert_if_new(
        "IMAGE_ANALYSIS_FAILURE",
        "warning",
        "AI Soil Image Analysis Failed",
        error_message,
        None,
    )
