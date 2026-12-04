"""Lightweight scikit-learn + Pillow/NumPy training pipeline for AI soil moisture estimation.

Trains:
1. 4-class RandomForest classification model (`soil_model.joblib`) on 12 visual/colorimetric features
2. Separate calibrated GradientBoosting regression model (`soil_regression_model.joblib`) when
   `dataset/moisture_labels.csv` provides >= 20 paired numeric reference moisture % values.
"""
from __future__ import annotations

import csv
import json
import sys
from pathlib import Path
from typing import Any

import joblib
import numpy as np
from sklearn.ensemble import GradientBoostingRegressor, RandomForestClassifier
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    mean_absolute_error,
    mean_squared_error,
    precision_recall_fscore_support,
)
from sklearn.model_selection import GroupShuffleSplit

from soil_image_utils import (
    FOLDER_TO_CLASS,
    SOIL_CLASSES,
    ImageValidationError,
    extract_soil_visual_features,
    load_and_preprocess_path,
)

BASE_DIR = Path(__file__).resolve().parent
DATASET_DIR = BASE_DIR.parent / "dataset"
MODEL_PATH = BASE_DIR / "soil_model.joblib"
REG_MODEL_PATH = BASE_DIR / "soil_regression_model.joblib"
META_PATH = BASE_DIR / "soil_model_meta.json"


def _load_from_csv(csv_path: Path) -> list[dict[str, Any]]:
    records: list[dict[str, Any]] = []
    if not csv_path.exists():
        return records
    with open(csv_path, "r", encoding="utf-8") as fh:
        lines = [ln for ln in fh if ln.strip() and not ln.strip().startswith("#")]
    if len(lines) <= 1:
        return records
    reader = csv.DictReader(lines)
    for row in reader:
        img_rel = (row.get("image_path") or "").strip()
        cond = (row.get("condition_label") or "").strip().upper()
        if not img_rel or cond not in SOIL_CLASSES:
            continue
        full_path = DATASET_DIR / img_rel
        if not full_path.exists():
            continue
        moisture_str = (row.get("moisture_percentage") or "").strip()
        moisture_val = float(moisture_str) if moisture_str else None
        sample_id = (row.get("sample_id") or full_path.stem).strip()
        records.append({
            "path": full_path,
            "sample_id": sample_id,
            "class_idx": SOIL_CLASSES.index(cond),
            "moisture_pct": moisture_val,
        })
    return records


def _load_split_folders(split_name: str) -> list[dict[str, Any]]:
    split_dir = DATASET_DIR / split_name
    records: list[dict[str, Any]] = []
    if not split_dir.exists():
        return records
    for folder_name, label_name in FOLDER_TO_CLASS.items():
        class_dir = split_dir / folder_name
        if not class_dir.exists():
            continue
        for img_path in sorted(class_dir.iterdir()):
            if img_path.is_file() and img_path.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}:
                sample_id = img_path.stem.split("_")[0]
                records.append({
                    "path": img_path,
                    "sample_id": f"{folder_name}:{sample_id}",
                    "class_idx": SOIL_CLASSES.index(label_name),
                    "moisture_pct": None,
                })
    return records


def _prepare_features(records: list[dict[str, Any]]) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    xs, ys, regs = [], [], []
    for rec in records:
        try:
            rgb01 = load_and_preprocess_path(rec["path"])
            vec, _ = extract_soil_visual_features(rgb01)
        except ImageValidationError as exc:
            print(f"[SKIP INVALID IMAGE] {rec['path']}: {exc}")
            continue
        xs.append(vec)
        ys.append(rec["class_idx"])
        regs.append(np.nan if rec["moisture_pct"] is None else float(rec["moisture_pct"]))
    if not xs:
        return np.empty((0, 12), dtype=np.float32), np.empty((0,), dtype=np.int32), np.empty((0,), dtype=np.float32)
    return np.stack(xs, axis=0), np.array(ys, dtype=np.int32), np.array(regs, dtype=np.float32)


def train() -> dict[str, Any]:
    csv_records = _load_from_csv(DATASET_DIR / "moisture_labels.csv")
    if csv_records:
        groups = np.array([r["sample_id"] for r in csv_records])
        gss1 = GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=42)
        tr_val_idx, te_idx = next(gss1.split(csv_records, groups=groups))
        tr_val_records = [csv_records[i] for i in tr_val_idx]
        test_records = [csv_records[i] for i in te_idx]

        tv_groups = np.array([r["sample_id"] for r in tr_val_records])
        gss2 = GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=42)
        tr_idx, val_idx = next(gss2.split(tr_val_records, groups=tv_groups))
        train_records = [tr_val_records[i] for i in tr_idx]
        val_records = [tr_val_records[i] for i in val_idx]
    else:
        train_records = _load_split_folders("train")
        val_records = _load_split_folders("validation")
        test_records = _load_split_folders("test")

    if len(train_records) < 8:
        raise RuntimeError(
            "Insufficient labelled soil images found in dataset/. "
            "Built-in Pillow/NumPy CV heuristics already run without training; "
            "supply genuine agricultural soil images under dataset/ to fit custom scikit-learn models."
        )

    train_samples = {r["sample_id"] for r in train_records}
    test_samples = {r["sample_id"] for r in test_records}
    overlap = train_samples & test_samples
    if overlap:
        raise RuntimeError(f"Data leakage detected: sample_ids in both train and test: {sorted(overlap)[:5]}")

    X_train, y_train, reg_train = _prepare_features(train_records)
    X_val, y_val, reg_val = _prepare_features(val_records)
    X_test, y_test, reg_test = _prepare_features(test_records)

    classifier = RandomForestClassifier(n_estimators=160, random_state=42, class_weight="balanced")
    classifier.fit(X_train, y_train)
    joblib.dump(classifier, MODEL_PATH)

    eval_X = X_test if len(X_test) > 0 else (X_val if len(X_val) > 0 else X_train)
    eval_y = y_test if len(X_test) > 0 else (y_val if len(X_val) > 0 else y_train)
    preds = classifier.predict(eval_X)
    acc = float(accuracy_score(eval_y, preds))
    prec, rec, f1, _ = precision_recall_fscore_support(eval_y, preds, average="weighted", zero_division=0)

    valid_tr_reg = ~np.isnan(reg_train)
    calibrated_reg = False
    reg_metrics: dict[str, Any] = {"available": False, "mae": None, "rmse": None}

    if int(np.sum(valid_tr_reg)) >= 20:
        regressor = GradientBoostingRegressor(n_estimators=120, random_state=42)
        regressor.fit(X_train[valid_tr_reg], reg_train[valid_tr_reg])
        joblib.dump(regressor, REG_MODEL_PATH)
        valid_ev_reg = ~np.isnan(reg_test) if len(X_test) > 0 else valid_tr_reg
        ev_reg_X = X_test[valid_ev_reg] if len(X_test) > 0 else X_train[valid_tr_reg]
        ev_reg_y = reg_test[valid_ev_reg] if len(X_test) > 0 else reg_train[valid_tr_reg]
        if len(ev_reg_X) > 0:
            reg_preds = np.clip(regressor.predict(ev_reg_X), 0.0, 100.0)
            mae = float(mean_absolute_error(ev_reg_y, reg_preds))
            rmse = float(np.sqrt(mean_squared_error(ev_reg_y, reg_preds)))
            calibrated_reg = True
            reg_metrics = {"available": True, "mae": round(mae, 3), "rmse": round(rmse, 3)}

    meta = {
        "model_version": "sklearn-soil-v1",
        "classes": SOIL_CLASSES,
        "calibrated_regression": calibrated_reg,
        "train_samples": int(len(X_train)),
        "val_samples": int(len(X_val)),
        "test_samples": int(len(X_test)),
        "classification_metrics": {
            "accuracy": round(acc, 4),
            "precision_weighted": round(float(prec), 4),
            "recall_weighted": round(float(rec), 4),
            "f1_weighted": round(float(f1), 4),
            "report": classification_report(eval_y, preds, target_names=SOIL_CLASSES, zero_division=0, output_dict=True),
        },
        "regression_metrics": reg_metrics,
    }
    META_PATH.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print("Saved scikit-learn classifier to", MODEL_PATH)
    print(json.dumps(meta, indent=2))
    return meta


if __name__ == "__main__":
    try:
        train()
    except RuntimeError as exc:
        print(f"TRAINING BLOCKED: {exc}", file=sys.stderr)
        sys.exit(1)
