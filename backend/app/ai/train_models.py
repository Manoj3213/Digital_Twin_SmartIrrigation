"""Train Scikit-learn regression models for AWH water generation & soil moisture forecasting."""
from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import joblib
import numpy as np
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from app.config import Config


def _dew_point_arr(temp_c: np.ndarray, rh_pct: np.ndarray) -> np.ndarray:
    a, b = 17.27, 237.7
    rh = np.clip(rh_pct, 5.0, 100.0)
    alpha = ((a * temp_c) / (b + temp_c)) + np.log(rh / 100.0)
    return (b * alpha) / (a - alpha)


def generate_training_data(n_samples: int = 2400, seed: int = 42) -> dict[str, Any]:
    rng = np.random.default_rng(seed)
    temp_c = rng.uniform(16.0, 42.0, n_samples)
    humidity_pct = rng.uniform(22.0, 95.0, n_samples)
    solar_w = rng.uniform(0.0, 160.0, n_samples)
    battery_pct = rng.uniform(15.0, 100.0, n_samples)
    soil_now = rng.uniform(15.0, 80.0, n_samples)
    irrigation_l = rng.choice([0.0, 2.0, 4.0, 6.0, 8.0], size=n_samples, p=[0.6, 0.1, 0.1, 0.1, 0.1])

    dew_point = _dew_point_arr(temp_c, humidity_pct)
    dew_margin = np.maximum(0.0, humidity_pct - 30.0)
    power_factor = np.where((solar_w > 20.0) | (battery_pct > 35.0), 0.45 + 0.55 * np.clip(solar_w / 150.0, 0.0, 1.0), 0.0)

    # Target 1: Atmospheric Water Generation rate (L/hr)
    awh_lph = (
        0.014 * dew_margin * power_factor
        + 0.006 * np.maximum(0.0, dew_point - 5.0) * power_factor
        + rng.normal(0.0, 0.03, n_samples)
    )
    awh_lph = np.clip(awh_lph, 0.0, 1.8)

    # Target 2: Future soil moisture after 6 hours (%)
    evap_6h = (0.18 * np.maximum(0.0, temp_c - 15.0) + 0.06 * (100.0 - humidity_pct) + 0.02 * solar_w) * 0.45
    soil_gain = irrigation_l * 2.8
    soil_6h = np.clip(soil_now - evap_6h + soil_gain + rng.normal(0.0, 0.8, n_samples), 8.0, 88.0)

    return {
        "X_awh": np.column_stack([temp_c, humidity_pct, dew_point, solar_w, battery_pct]),
        "y_awh": awh_lph,
        "X_soil": np.column_stack([soil_now, temp_c, humidity_pct, solar_w, irrigation_l]),
        "y_soil": soil_6h,
    }


def train_and_save_models(model_dir: Path | None = None) -> dict[str, Any]:
    target_dir = model_dir or Config.AI_MODEL_DIR
    target_dir.mkdir(parents=True, exist_ok=True)
    data = generate_training_data()

    # 1. AWH Yield Model (compact depth/trees and n_jobs=1 for fast, low-RAM cloud hosting)
    X_tr, X_te, y_tr, y_te = train_test_split(data["X_awh"], data["y_awh"], test_size=0.2, random_state=42)
    awh_pipe = Pipeline([
        ("scaler", StandardScaler()),
        ("model", RandomForestRegressor(n_estimators=40, max_depth=8, random_state=42, n_jobs=1)),
    ])
    awh_pipe.fit(X_tr, y_tr)
    awh_pred = awh_pipe.predict(X_te)

    # 2. Future Soil Moisture Model
    Xs_tr, Xs_te, ys_tr, ys_te = train_test_split(data["X_soil"], data["y_soil"], test_size=0.2, random_state=42)
    soil_pipe = Pipeline([
        ("scaler", StandardScaler()),
        ("model", GradientBoostingRegressor(n_estimators=110, max_depth=4, learning_rate=0.08, random_state=42)),
    ])
    soil_pipe.fit(Xs_tr, ys_tr)
    soil_pred = soil_pipe.predict(Xs_te)

    joblib.dump(awh_pipe, target_dir / "awh_yield_model.joblib")
    joblib.dump(soil_pipe, target_dir / "soil_moisture_model.joblib")

    metrics = {
        "awh_yield_model": {
            "algorithm": "RandomForestRegressor",
            "r2": round(float(r2_score(y_te, awh_pred)), 4),
            "mae_lph": round(float(mean_absolute_error(y_te, awh_pred)), 4),
            "features": ["temperature_c", "humidity_pct", "dew_point_c", "solar_power_w", "battery_level_pct"],
        },
        "soil_moisture_model": {
            "algorithm": "GradientBoostingRegressor",
            "r2": round(float(r2_score(ys_te, soil_pred)), 4),
            "mae_pct": round(float(mean_absolute_error(ys_te, soil_pred)), 4),
            "features": ["soil_moisture_pct", "temperature_c", "humidity_pct", "solar_power_w", "irrigation_liters"],
        },
    }
    with open(target_dir / "metrics.json", "w", encoding="utf-8") as fh:
        json.dump(metrics, fh, indent=2)
    return metrics


if __name__ == "__main__":
    print(json.dumps(train_and_save_models(), indent=2))
