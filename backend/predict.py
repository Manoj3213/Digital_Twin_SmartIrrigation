"""AI soil image inference module using TensorFlow/Keras soil_model.keras."""
from __future__ import annotations

import json
import sys
import threading
from pathlib import Path
from typing import Any, Optional

import numpy as np

from soil_image_utils import SOIL_CLASSES, ImageValidationError, validate_and_preprocess_bytes

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "soil_model.keras"
REG_MODEL_PATH = BASE_DIR / "soil_regression_model.keras"
META_PATH = BASE_DIR / "soil_model_meta.json"


class ModelUnavailableError(RuntimeError):
    """Raised when soil_model.keras has not been trained or cannot be loaded."""


class LowConfidenceError(RuntimeError):
    """Raised when prediction probability falls below the configured confidence threshold."""


class SoilMoisturePredictor:
    def __init__(self, model_path: Path = MODEL_PATH, reg_model_path: Path = REG_MODEL_PATH, meta_path: Path = META_PATH) -> None:
        self._model_path = Path(model_path)
        self._reg_model_path = Path(reg_model_path)
        self._meta_path = Path(meta_path)
        self._lock = threading.Lock()
        self._classifier = None
        self._regressor = None
        self._meta: dict[str, Any] = {}

    def status(self) -> dict[str, Any]:
        meta = self._read_meta()
        return {
            "model_available": self._model_path.exists(),
            "model_path": str(self._model_path.name),
            "calibrated_regression_available": bool(
                meta.get("calibrated_regression", False) and self._reg_model_path.exists()
            ),
            "model_version": meta.get("model_version", "mobilenetv2-soil-untrained"),
            "classes": SOIL_CLASSES,
            "classification_metrics": meta.get("classification_metrics"),
            "regression_metrics": meta.get("regression_metrics"),
        }

    def _read_meta(self) -> dict[str, Any]:
        if self._meta_path.exists():
            try:
                return json.loads(self._meta_path.read_text(encoding="utf-8"))
            except Exception:
                return {}
        return {}

    def _ensure_loaded(self) -> None:
        with self._lock:
            if not self._model_path.exists():
                raise ModelUnavailableError(
                    "Trained AI model (backend/soil_model.keras) is not available yet. "
                    "Supply a labelled agricultural soil dataset in dataset/ and run 'python train_model.py'."
                )
            if self._classifier is None:
                import tensorflow as tf
                self._classifier = tf.keras.models.load_model(self._model_path)
            self._meta = self._read_meta()
            if self._meta.get("calibrated_regression", False) and self._reg_model_path.exists():
                if self._regressor is None:
                    import tensorflow as tf
                    self._regressor = tf.keras.models.load_model(self._reg_model_path)
            else:
                self._regressor = None

    def predict_bytes(
        self,
        raw_bytes: bytes,
        filename: str = "soil.jpg",
        confidence_threshold: float = 0.55,
    ) -> dict[str, Any]:
        preprocessed, img_meta = validate_and_preprocess_bytes(raw_bytes, filename=filename)
        self._ensure_loaded()

        batch = np.expand_dims(preprocessed, axis=0)
        probs = np.asarray(self._classifier.predict(batch, verbose=0))[0]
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

        moisture_pct: Optional[float] = None
        if self._regressor is not None:
            reg_val = float(np.asarray(self._regressor.predict(batch, verbose=0)).flatten()[0])
            moisture_pct = round(max(0.0, min(100.0, reg_val)), 1)

        return {
            "predicted_condition": condition,
            "classification_confidence": round(confidence * 100.0, 1),
            "class_probabilities": {
                SOIL_CLASSES[i]: round(float(probs[i]) * 100.0, 1) for i in range(len(SOIL_CLASSES))
            },
            "moisture_percentage": moisture_pct,
            "calibrated_regression_used": moisture_pct is not None,
            "model_version": self._meta.get("model_version", "mobilenetv2-soil-v1"),
            "image_meta": img_meta,
        }


soil_predictor = SoilMoisturePredictor()

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python predict.py <path-to-soil-image>")
        sys.exit(1)
    p = Path(sys.argv[1])
    res = soil_predictor.predict_bytes(p.read_bytes(), filename=p.name)
    print(json.dumps(res, indent=2))
