"""Evaluate saved MobileNetV2 soil classifier & optional calibrated regressor."""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from sklearn.metrics import accuracy_score, classification_report, mean_absolute_error, mean_squared_error, precision_recall_fscore_support

from soil_image_utils import SOIL_CLASSES
from train_model import DATASET_DIR, MODEL_PATH, REG_MODEL_PATH, _load_from_csv, _load_split_folders, _prepare_arrays


def evaluate() -> dict:
    import tensorflow as tf

    if not MODEL_PATH.exists():
        raise RuntimeError(f"Trained model not found at {MODEL_PATH}. Run train_model.py first.")

    records = _load_split_folders("test") or _load_from_csv(DATASET_DIR / "moisture_labels.csv")
    if not records:
        raise RuntimeError("No test images found under dataset/test/ or dataset/moisture_labels.csv.")

    X_test, y_test, reg_test = _prepare_arrays(records)
    model = tf.keras.models.load_model(MODEL_PATH)
    probs = model.predict(X_test, verbose=0)
    preds = np.argmax(probs, axis=1)

    acc = float(accuracy_score(y_test, preds))
    prec, rec, f1, _ = precision_recall_fscore_support(y_test, preds, average="weighted", zero_division=0)
    report = classification_report(y_test, preds, target_names=SOIL_CLASSES, zero_division=0, output_dict=True)

    result = {
        "samples_evaluated": int(len(X_test)),
        "accuracy": round(acc, 4),
        "precision": round(float(prec), 4),
        "recall": round(float(rec), 4),
        "f1_score": round(float(f1), 4),
        "per_class": report,
        "regression": {"calibrated": False, "mae": None, "rmse": None},
    }

    valid_reg = ~np.isnan(reg_test)
    if REG_MODEL_PATH.exists() and int(np.sum(valid_reg)) > 0:
        reg_model = tf.keras.models.load_model(REG_MODEL_PATH)
        reg_preds = np.clip(reg_model.predict(X_test[valid_reg], verbose=0).flatten(), 0.0, 100.0)
        mae = float(mean_absolute_error(reg_test[valid_reg], reg_preds))
        rmse = float(np.sqrt(mean_squared_error(reg_test[valid_reg], reg_preds)))
        result["regression"] = {"calibrated": True, "mae": round(mae, 3), "rmse": round(rmse, 3)}

    print(json.dumps(result, indent=2))
    return result


if __name__ == "__main__":
    try:
        evaluate()
    except RuntimeError as exc:
        print(f"EVALUATION FAILED: {exc}", file=sys.stderr)
        sys.exit(1)
