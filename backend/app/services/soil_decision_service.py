"""Crop-specific and soil-specific irrigation recommendation engine."""
from __future__ import annotations

from typing import Any, Optional

CROP_PROFILES: dict[str, dict[str, float]] = {
    "Maize / Sweetcorn": {"min_pct": 35.0, "target_pct": 62.0, "waterlog_pct": 78.0},
    "Millets (Semi-Arid)": {"min_pct": 25.0, "target_pct": 50.0, "waterlog_pct": 72.0},
    "Rice / Paddy": {"min_pct": 55.0, "target_pct": 80.0, "waterlog_pct": 92.0},
    "Tomato / Vegetables": {"min_pct": 45.0, "target_pct": 70.0, "waterlog_pct": 82.0},
    "Wheat": {"min_pct": 32.0, "target_pct": 58.0, "waterlog_pct": 76.0},
}

SOIL_MODIFIERS: dict[str, dict[str, float]] = {
    "Sandy Loam": {"min_delta": 3.0, "waterlog_delta": 4.0},
    "Red Loam": {"min_delta": 0.0, "waterlog_delta": 0.0},
    "Clay Loam": {"min_delta": -3.0, "waterlog_delta": -4.0},
    "Black Cotton (Clay)": {"min_delta": -5.0, "waterlog_delta": -6.0},
}


def compute_effective_thresholds(cfg: dict[str, Any]) -> dict[str, Any]:
    crop_type = str(cfg.get("crop_type", "Maize / Sweetcorn"))
    soil_type = str(cfg.get("soil_type", "Red Loam"))
    crop = CROP_PROFILES.get(crop_type, CROP_PROFILES["Maize / Sweetcorn"])
    soil = SOIL_MODIFIERS.get(soil_type, SOIL_MODIFIERS["Red Loam"])

    use_custom = bool(cfg.get("use_custom_thresholds", False))
    base_min = float(cfg.get("soil_moisture_min", crop["min_pct"])) if use_custom else crop["min_pct"]
    base_target = float(cfg.get("soil_moisture_target", crop["target_pct"])) if use_custom else crop["target_pct"]
    base_waterlog = float(cfg.get("waterlogging_threshold", crop["waterlog_pct"])) if use_custom else crop["waterlog_pct"]

    eff_min = round(max(12.0, min(80.0, base_min + soil["min_delta"])), 1)
    eff_target = round(max(eff_min + 10.0, min(88.0, base_target)), 1)
    eff_waterlog = round(max(eff_target + 6.0, min(96.0, base_waterlog + soil["waterlog_delta"])), 1)

    return {
        "crop_type": crop_type,
        "soil_type": soil_type,
        "effective_min_pct": eff_min,
        "effective_target_pct": eff_target,
        "effective_waterlogging_pct": eff_waterlog,
    }


def evaluate_irrigation_decision(
    predicted_condition: str,
    moisture_percentage: Optional[float],
    cfg: dict[str, Any],
) -> dict[str, Any]:
    """Return software-simulated irrigation status & actionable explanation."""
    thresholds = compute_effective_thresholds(cfg)
    crop = thresholds["crop_type"]
    soil = thresholds["soil_type"]
    eff_min = thresholds["effective_min_pct"]
    eff_target = thresholds["effective_target_pct"]
    eff_waterlog = thresholds["effective_waterlogging_pct"]

    cond = predicted_condition.upper().strip()

    if cond == "VERY WET SOIL" or (moisture_percentage is not None and moisture_percentage >= eff_waterlog):
        return {
            "irrigation_status": "STOP IRRIGATION",
            "simulated_pump_action": "SIMULATED_STOP",
            "severity": "warning",
            "recommendation_detail": (
                f"Waterlogging risk detected for {crop} on {soil}. Stop simulated irrigation immediately "
                f"(waterlogging limit {eff_waterlog}%)."
            ),
            "thresholds": thresholds,
        }

    if cond == "DRY SOIL" or (moisture_percentage is not None and moisture_percentage < eff_min):
        pct_note = f" ({moisture_percentage:.1f}% < min {eff_min}%)" if moisture_percentage is not None else ""
        return {
            "irrigation_status": "IRRIGATION REQUIRED",
            "simulated_pump_action": "SIMULATED_START",
            "severity": "critical",
            "recommendation_detail": (
                f"Dry soil detected{pct_note} for {crop} ({soil}). Software simulation recommends starting "
                f"irrigation until moisture reaches {eff_target}%."
            ),
            "thresholds": thresholds,
        }

    if cond == "MODERATELY MOIST SOIL":
        high_demand_crop = crop in ("Rice / Paddy", "Tomato / Vegetables")
        if moisture_percentage is not None and moisture_percentage < eff_min + 6.0 and high_demand_crop:
            return {
                "irrigation_status": "IRRIGATION REQUIRED",
                "simulated_pump_action": "SIMULATED_START",
                "severity": "warning",
                "recommendation_detail": (
                    f"{crop} has high root-zone water demand on {soil}. Moisture ({moisture_percentage:.1f}%) "
                    f"is approaching minimum ({eff_min}%); schedule irrigation soon."
                ),
                "thresholds": thresholds,
            }
        return {
            "irrigation_status": "MONITOR",
            "simulated_pump_action": "SIMULATED_STANDBY",
            "severity": "info",
            "recommendation_detail": (
                f"Soil is moderately moist for {crop} on {soil}. Monitor condition and re-check with a soil photo before irrigating."
            ),
            "thresholds": thresholds,
        }

    # MOIST SOIL
    return {
        "irrigation_status": "NOT REQUIRED",
        "simulated_pump_action": "SIMULATED_STANDBY",
        "severity": "ok",
        "recommendation_detail": (
            f"Soil moisture is optimal for {crop} on {soil}. Irrigation is not required."
        ),
        "thresholds": thresholds,
    }
