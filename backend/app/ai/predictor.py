"""Scikit-learn inference service for AWH generation, soil forecast, solar budget, and irrigation schedule."""
from __future__ import annotations

import json
import logging
import math
import threading
from datetime import datetime, timedelta, timezone
from typing import Any

import joblib
import numpy as np

from app.ai.train_models import train_and_save_models
from app.config import Config

logger = logging.getLogger(__name__)


class AIPredictorService:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._awh_model = None
        self._soil_model = None
        self._metrics: dict[str, Any] = {}

    def _ensure_loaded(self) -> None:
        with self._lock:
            if self._awh_model is not None and self._soil_model is not None:
                return
            awh_path = Config.AI_MODEL_DIR / "awh_yield_model.joblib"
            soil_path = Config.AI_MODEL_DIR / "soil_moisture_model.joblib"
            metrics_path = Config.AI_MODEL_DIR / "metrics.json"
            if awh_path.exists() and soil_path.exists():
                try:
                    if metrics_path.exists():
                        with open(metrics_path, "r", encoding="utf-8") as fh:
                            self._metrics = json.load(fh)
                    self._awh_model = joblib.load(awh_path)
                    self._soil_model = joblib.load(soil_path)
                    return
                except Exception as exc:
                    logger.warning("Failed to load cached AI joblib models (%s); retraining locally.", exc)
                    self._awh_model = None
                    self._soil_model = None

            self._metrics = train_and_save_models(Config.AI_MODEL_DIR)
            self._awh_model = joblib.load(awh_path)
            self._soil_model = joblib.load(soil_path)

    def retrain(self) -> dict[str, Any]:
        with self._lock:
            self._metrics = train_and_save_models(Config.AI_MODEL_DIR)
            self._awh_model = joblib.load(Config.AI_MODEL_DIR / "awh_yield_model.joblib")
            self._soil_model = joblib.load(Config.AI_MODEL_DIR / "soil_moisture_model.joblib")
            return self._metrics

    @staticmethod
    def _dew_point(temp_c: float, rh_pct: float) -> float:
        a, b = 17.27, 237.7
        rh = max(1.0, min(100.0, rh_pct))
        alpha = ((a * temp_c) / (b + temp_c)) + math.log(rh / 100.0)
        return (b * alpha) / (a - alpha)

    def predict(self, reading: dict[str, Any], cfg: dict[str, Any]) -> dict[str, Any]:
        self._ensure_loaded()

        temp_c = float(reading.get("temperature_c") if reading.get("temperature_c") is not None else 29.0)
        humidity_pct = float(reading.get("humidity_pct") if reading.get("humidity_pct") is not None else 65.0)
        raw_soil = reading.get("soil_moisture_pct")
        soil_cond = str(reading.get("soil_condition") or "").upper()
        cond_midpoints = {
            "DRY SOIL": 22.0,
            "MODERATELY MOIST SOIL": 38.0,
            "MOIST SOIL": 55.0,
            "VERY WET SOIL": 78.0,
        }
        if raw_soil is not None:
            soil_pct = float(raw_soil)
            soil_source_note = "calibrated AI soil moisture"
        elif soil_cond in cond_midpoints:
            soil_pct = cond_midpoints[soil_cond]
            soil_source_note = f"coarse midpoint for AI category '{soil_cond}' (uncalibrated)"
        else:
            soil_pct = 40.0
            soil_source_note = "baseline reference (no soil image analyzed yet)"
        solar_w = float(reading.get("solar_power_w") if reading.get("solar_power_w") is not None else 95.0)
        battery_pct = float(reading.get("battery_level_pct") if reading.get("battery_level_pct") is not None else 75.0)
        tank_liters = float(reading.get("water_tank_liters") if reading.get("water_tank_liters") is not None else 22.0)
        tank_cap = float(cfg.get("tank_capacity_liters") if cfg.get("tank_capacity_liters") is not None else 50.0)
        rated_w = float(cfg.get("solar_rated_watts") if cfg.get("solar_rated_watts") is not None else 150.0)
        soil_min = float(cfg.get("soil_moisture_min") if cfg.get("soil_moisture_min") is not None else 35.0)
        soil_target = float(cfg.get("soil_moisture_target") if cfg.get("soil_moisture_target") is not None else 62.0)
        flow_lpm = float(cfg.get("pump_flow_rate_lpm") if cfg.get("pump_flow_rate_lpm") is not None else 2.5)

        now = datetime.now(timezone.utc)
        dew_point = self._dew_point(temp_c, humidity_pct)

        # Current hourly AWH prediction
        current_awh_lph = float(
            self._awh_model.predict(np.array([[temp_c, humidity_pct, dew_point, solar_w, battery_pct]]))[0]
        )

        # Build 24-hour horizon forecast (4-hour intervals: +4h, +8h, +12h, +16h, +20h, +24h)
        hourly_labels: list[str] = []
        awh_hourly_lph: list[float] = []
        solar_forecast_w: list[float] = []
        soil_no_irrig: list[float] = []
        soil_with_irrig: list[float] = []

        sim_soil_dry = soil_pct
        sim_soil_opt = soil_pct
        total_24h_water_l = 0.0
        total_solar_wh = 0.0

        # Estimate irrigation requirement to reach target moisture
        deficit_pct = max(0.0, soil_target - soil_pct)
        irrigation_needed_l = round(deficit_pct / 2.8, 2) if soil_pct < soil_target else 0.0

        for step_h in range(3, 25, 3):  # 8 steps of 3h = 24h
            future_dt = now + timedelta(hours=step_h)
            hr = (future_dt.hour + 5.5) % 24.0  # local daytime approximation
            hourly_labels.append(f"+{step_h}h")

            sun_curve = max(0.0, math.sin(((hr - 6.0) / 12.0) * math.pi)) if 6.0 <= hr <= 18.0 else 0.0
            pred_solar = round(rated_w * sun_curve, 1)
            pred_temp = round(temp_c - 3.0 + 6.0 * sun_curve, 1)
            pred_hum = round(max(28.0, min(92.0, humidity_pct + 10.0 - 16.0 * sun_curve)), 1)
            pred_dp = self._dew_point(pred_temp, pred_hum)
            pred_bat = max(20.0, min(98.0, battery_pct + (pred_solar - 40.0) * 0.1))

            pred_awh = float(
                self._awh_model.predict(np.array([[pred_temp, pred_hum, pred_dp, pred_solar, pred_bat]]))[0]
            )
            pred_awh = round(max(0.0, pred_awh), 3)
            awh_hourly_lph.append(pred_awh)
            solar_forecast_w.append(pred_solar)
            total_24h_water_l += pred_awh * 3.0
            total_solar_wh += pred_solar * 3.0

            # Predict 3h soil decay (scaled from 6h model)
            soil_6h_dry = float(self._soil_model.predict(np.array([[sim_soil_dry, pred_temp, pred_hum, pred_solar, 0.0]]))[0])
            sim_soil_dry = round(max(10.0, sim_soil_dry + 0.55 * (soil_6h_dry - sim_soil_dry)), 1)
            soil_no_irrig.append(sim_soil_dry)

            irrig_dose = irrigation_needed_l if (step_h == 6 and irrigation_needed_l > 0) else 0.0
            soil_6h_opt = float(self._soil_model.predict(np.array([[sim_soil_opt, pred_temp, pred_hum, pred_solar, irrig_dose]]))[0])
            sim_soil_opt = round(min(85.0, max(10.0, sim_soil_opt + 0.6 * (soil_6h_opt - sim_soil_opt))), 1)
            soil_with_irrig.append(sim_soil_opt)

        # Urgency & schedule recommendation
        if soil_pct < 25.0:
            urgency = "CRITICAL"
            window = "Immediate (Now) + Follow-up at 06:00"
        elif soil_pct < soil_min:
            urgency = "HIGH"
            window = "Next low-evaporation window (18:00 - 20:00 or 05:30 - 07:00)"
        elif soil_pct < soil_target - 5.0:
            urgency = "MODERATE"
            window = "Scheduled morning cycle (06:00 - 06:15)"
        else:
            urgency = "LOW"
            window = "Standby — soil moisture within optimal range"

        pump_minutes = round(irrigation_needed_l / max(0.5, flow_lpm), 1) if irrigation_needed_l > 0 else 0.0
        usable_tank = max(0.0, tank_liters - (tank_cap * float(cfg.get("critical_water_threshold", 8.0)) / 100.0))
        tank_covers_need = usable_tank >= irrigation_needed_l

        battery_wh_available = (battery_pct / 100.0) * Config.BATTERY_CAPACITY_WH
        awh_runtime_hours = round(battery_wh_available / 45.0, 1)

        explanations = [
            f"Soil baseline source: {soil_source_note}.",
            f"At {temp_c:.1f}°C and {humidity_pct:.0f}% RH (dew point {dew_point:.1f}°C), the Peltier AWG unit is predicted to condense {current_awh_lph:.2f} L/hr now and {total_24h_water_l:.2f} L over the next 24 hours.",
            f"Without irrigation, soil moisture is projected to decline from {soil_pct:.1f}% to {soil_no_irrig[1]:.1f}% in 6 hours and {soil_no_irrig[-1]:.1f}% in 24 hours.",
            f"Recommended irrigation dose: {irrigation_needed_l:.1f} L (~{pump_minutes:.1f} min pump runtime). Tank usable reserve is {usable_tank:.1f} L ({'sufficient' if tank_covers_need else 'harvesting replenishment needed'}).",
            f"Solar energy forecast yields ~{total_solar_wh:.0f} Wh/day; current battery reserve ({battery_pct:.0f}%) supports ~{awh_runtime_hours:.1f} h of standalone AWG operation.",
        ]

        return {
            "generated_at": now.isoformat(),
            "data_source": reading.get("data_source", "SIMULATION"),
            "current_awh_rate_lph": round(max(0.0, current_awh_lph), 3),
            "predicted_24h_water_liters": round(total_24h_water_l, 2),
            "predicted_6h_soil_moisture_pct": soil_no_irrig[1],
            "predicted_24h_soil_moisture_pct": soil_no_irrig[-1],
            "irrigation_requirement_liters": irrigation_needed_l,
            "recommended_pump_minutes": pump_minutes,
            "urgency": urgency,
            "recommended_schedule_window": window,
            "tank_covers_requirement": tank_covers_need,
            "solar_forecast_24h_wh": round(total_solar_wh, 1),
            "battery_autonomy_hours": awh_runtime_hours,
            "horizon": {
                "labels": hourly_labels,
                "awh_rate_lph": awh_hourly_lph,
                "solar_power_w": solar_forecast_w,
                "soil_without_irrigation_pct": soil_no_irrig,
                "soil_with_irrigation_pct": soil_with_irrig,
            },
            "explanations": explanations,
            "model_metrics": self._metrics,
        }


ai_predictor = AIPredictorService()
