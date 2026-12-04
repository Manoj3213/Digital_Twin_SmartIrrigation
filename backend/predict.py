"""Lightweight AI soil image inference using Pillow/NumPy CV heuristics & optional scikit-learn models."""
from __future__ import annotations

import json
import sys
import threading
from pathlib import Path
from typing import Any, Optional

import joblib
import numpy as np

from soil_image_utils import (
    SOIL_CLASSES,
    ImageValidationError,
    extract_soil_visual_features,
    validate_and_preprocess_bytes,
)

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "soil_model.joblib"
REG_MODEL_PATH = BASE_DIR / "soil_regression_model.joblib"
META_PATH = BASE_DIR / "soil_model_meta.json"


class ModelUnavailableError(RuntimeError):
    """Raised when a configured trained model cannot be loaded."""


class LowConfidenceError(RuntimeError):
    """Raised when prediction probability falls below the configured confidence threshold."""


def _heuristic_predict(feat_dict: dict[str, float]) -> tuple[np.ndarray, float]:
    """Deterministic optical moisture scoring from luminance, dark fraction, saturation & texture."""
    lum = feat_dict["lum_mean"]
    dark_frac = feat_dict["dark_fraction"]
    sat = feat_dict["sat_mean"]
    warmth = feat_dict["warmth_rb"]
    gloss = feat_dict["wet_gloss_fraction"]

    # Darker soil surface + higher dark-pixel fraction + specular water glint indicate higher moisture;
    # pale/bright dusty warmth shifts downward toward dry soil.
    darkness_score = max(0.0, min(1.0, (0.82 - lum) / 0.72))
    wetness_index = (
        0.64 * darkness_score
        + 0.22 * dark_frac
        + 0.10 * min(1.0, sat * 1.4)
        + 0.08 * min(1.0, gloss * 3.0)
        - 0.08 * max(0.0, warmth)
    )
    wetness_index = max(0.03, min(0.97, wetness_index))
    moisture_pct = round(8.0 + wetness_index * 84.0, 1)

    # Canonical class centers along [0, 1] wetness index
    centers = np.array([0.16, 0.42, 0.66, 0.88], dtype=np.float32)
    sigma = 0.14
    logits = -((wetness_index - centers) ** 2) / (2.0 * (sigma ** 2))
    logits -= np.max(logits)
    exp_l = np.exp(logits)
    probs = exp_l / np.sum(exp_l)
    return probs.astype(np.float32), moisture_pct


class SoilMoisturePredictor:
    def __init__(
        self,
        model_path: Path = MODEL_PATH,
        reg_model_path: Path = REG_MODEL_PATH,
        meta_path: Path = META_PATH,
    ) -> None:
        self._model_path = Path(model_path)
        self._reg_model_path = Path(reg_model_path)
        self._meta_path = Path(meta_path)
        self._lock = threading.Lock()
        self._classifier = None
        self._regressor = None
        self._meta: dict[str, Any] = {}

    def _read_meta(self) -> dict[str, Any]:
        if self._meta_path.exists():
            try:
                return json.loads(self._meta_path.read_text(encoding="utf-8"))
            except Exception:
                return {}
        return {}

    def status(self) -> dict[str, Any]:
        meta = self._read_meta()
        has_trained = self._model_path.exists()
        return {
            "model_available": True,
            "model_path": str(self._model_path.name) if has_trained else "builtin-pillow-numpy-cv",
            "trained_sklearn_active": has_trained,
            "calibrated_regression_available": bool(
                (meta.get("calibrated_regression", False) and self._reg_model_path.exists())
                or not has_trained
            ),
            "model_version": meta.get("model_version", "sklearn-soil-v1") if has_trained else "pillow-numpy-cv-v1",
            "classes": SOIL_CLASSES,
            "classification_metrics": meta.get("classification_metrics"),
            "regression_metrics": meta.get("regression_metrics"),
        }

    def _load_optional_models(self) -> None:
        with self._lock:
            self._meta = self._read_meta()
            if self._model_path.exists() and self._classifier is None:
                self._classifier = joblib.load(self._model_path)
            if self._reg_model_path.exists() and self._regressor is None:
                self._regressor = joblib.load(self._reg_model_path)

    def predict_bytes(
        self,
        raw_bytes: bytes,
        filename: str = "soil.jpg",
        confidence_threshold: float = 0.50,
    ) -> dict[str, Any]:
        rgb01, img_meta = validate_and_preprocess_bytes(raw_bytes, filename=filename)
        feat_vec, feat_dict = extract_soil_visual_features(rgb01)
        self._load_optional_models()

        if self._classifier is not None:
            x = feat_vec.reshape(1, -1)
            probs = np.asarray(self._classifier.predict_proba(x)[0], dtype=np.float32)
            model_version = self._meta.get("model_version", "sklearn-soil-v1")
            moisture_pct: Optional[float] = None
            if self._regressor is not None:
                reg_val = float(np.asarray(self._regressor.predict(x)).flatten()[0])
                moisture_pct = round(max(0.0, min(100.0, reg_val)), 1)
        else:
            probs, moisture_pct = _heuristic_predict(feat_dict)
            model_version = "pillow-numpy-cv-v1"

        if probs.shape[0] != len(SOIL_CLASSES):
            raise RuntimeError(f"Unexpected model output shape: {probs.shape}")

        best_idx = int(np.argmax(probs))
        confidence = float(probs[best_idx])
        condition = SOIL_CLASSES[best_idx]

        if confidence < confidence_threshold:
            raise LowConfidenceError(
                f"Low AI classification confidence ({confidence * 100:.1f}% < {confidence_threshold * 100:.0f}%). "
                "Please capture a clearer, well-lit close-up photo of the soil surface."
            )

        return {
            "predicted_condition": condition,
            "classification_confidence": round(confidence * 100.0, 1),
            "class_probabilities": {
                SOIL_CLASSES[i]: round(float(probs[i]) * 100.0, 1) for i in range(len(SOIL_CLASSES))
            },
            "moisture_percentage": moisture_pct,
            "calibrated_regression_used": self._regressor is not None,
            "model_version": model_version,
            "image_meta": {**img_meta, "visual_features": feat_dict},
        }


soil_predictor = SoilMoisturePredictor()

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python predict.py <path-to-soil-image>")
        sys.exit(1)
    p = Path(sys.argv[1])
    res = soil_predictor.predict_bytes(p.read_bytes(), filename=p.name)
    print(json.dumps(res, indent=2))
