"""TensorFlow/Keras MobileNetV2 training pipeline for AI soil moisture estimation.

Trains:
1. 4-class classification model (`soil_model.keras`):
   DRY SOIL, MODERATELY MOIST SOIL, MOIST SOIL, VERY WET SOIL
2. Separate calibrated regression model (`soil_regression_model.keras`) when
   `dataset/moisture_labels.csv` provides paired numeric reference moisture %.

Enforces group-aware sample splitting via `sample_id` so images from the same
physical soil sample never leak across train/validation/test sets.
"""
from __future__ import annotations

import csv
import json
import sys
from pathlib import Path
from typing import Any

import numpy as np
from sklearn.metrics import accuracy_score, classification_report, mean_absolute_error, mean_squared_error, precision_recall_fscore_support
from sklearn.model_selection import GroupShuffleSplit

from soil_image_utils import (
    FOLDER_TO_CLASS,
    IMG_SIZE,
    SOIL_CLASSES,
    ImageValidationError,
    load_and_preprocess_path,
)

BASE_DIR = Path(__file__).resolve().parent
DATASET_DIR = BASE_DIR.parent / "dataset"
MODEL_PATH = BASE_DIR / "soil_model.keras"
REG_MODEL_PATH = BASE_DIR / "soil_regression_model.keras"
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
                # Infer sample_id prefix before '_' if present so multi-angle shots group together
                sample_id = img_path.stem.split("_")[0]
                records.append({
                    "path": img_path,
                    "sample_id": f"{folder_name}:{sample_id}",
                    "class_idx": SOIL_CLASSES.index(label_name),
                    "moisture_pct": None,
                })
    return records


def _prepare_arrays(records: list[dict[str, Any]]) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    xs, ys, regs = [], [], []
    for rec in records:
        try:
            tensor = load_and_preprocess_path(rec["path"])
        except ImageValidationError as exc:
            print(f"[SKIP INVALID IMAGE] {rec['path']}: {exc}")
            continue
        xs.append(tensor)
        ys.append(rec["class_idx"])
        regs.append(np.nan if rec["moisture_pct"] is None else float(rec["moisture_pct"]))
    if not xs:
        return np.empty((0, *IMG_SIZE, 3), dtype=np.float32), np.empty((0,), dtype=np.int32), np.empty((0,), dtype=np.float32)
    return np.stack(xs, axis=0), np.array(ys, dtype=np.int32), np.array(regs, dtype=np.float32)


def build_mobilenetv2_classifier(num_classes: int = 4):
    import tensorflow as tf
    from tensorflow.keras import layers, models

    augmentation = tf.keras.Sequential([
        layers.RandomFlip("horizontal_and_vertical"),
        layers.RandomRotation(0.15),
        layers.RandomZoom(0.15),
        layers.RandomContrast(0.15),
    ], name="soil_augmentation")

    base = tf.keras.applications.MobileNetV2(
        input_shape=(*IMG_SIZE, 3),
        include_top=False,
        weights="imagenet",
    )
    base.trainable = False

    inputs = layers.Input(shape=(*IMG_SIZE, 3))
    x = augmentation(inputs)
    x = base(x, training=False)
    x = layers.GlobalAveragePooling2D()(x)
    x = layers.Dropout(0.3)(x)
    x = layers.Dense(128, activation="relu")(x)
    x = layers.Dropout(0.2)(x)
    outputs = layers.Dense(num_classes, activation="softmax")(x)

    model = models.Model(inputs, outputs, name="mobilenetv2_soil_classifier")
    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=1e-3),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
    )
    return model


def build_mobilenetv2_regressor():
    import tensorflow as tf
    from tensorflow.keras import layers, models

    augmentation = tf.keras.Sequential([
        layers.RandomFlip("horizontal_and_vertical"),
        layers.RandomRotation(0.15),
        layers.RandomZoom(0.15),
    ], name="soil_reg_augmentation")

    base = tf.keras.applications.MobileNetV2(
        input_shape=(*IMG_SIZE, 3),
        include_top=False,
        weights="imagenet",
    )
    base.trainable = False

    inputs = layers.Input(shape=(*IMG_SIZE, 3))
    x = augmentation(inputs)
    x = base(x, training=False)
    x = layers.GlobalAveragePooling2D()(x)
    x = layers.Dropout(0.25)(x)
    x = layers.Dense(96, activation="relu")(x)
    outputs = layers.Dense(1, activation="linear")(x)

    model = models.Model(inputs, outputs, name="mobilenetv2_soil_regressor")
    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=1e-3),
        loss="mse",
        metrics=["mae"],
    )
    return model


def train() -> dict[str, Any]:
    import tensorflow as tf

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
            "See dataset/README.md to supply genuine agricultural soil images across "
            "DRY_SOIL, MODERATELY_MOIST_SOIL, MOIST_SOIL, and VERY_WET_SOIL before training."
        )

    # Guarantee no sample_id overlap between train and test
    train_samples = {r["sample_id"] for r in train_records}
    test_samples = {r["sample_id"] for r in test_records}
    overlap = train_samples & test_samples
    if overlap:
        raise RuntimeError(f"Data leakage detected: sample_ids in both train and test: {sorted(overlap)[:5]}")

    X_train, y_train, reg_train = _prepare_arrays(train_records)
    X_val, y_val, reg_val = _prepare_arrays(val_records)
    X_test, y_test, reg_test = _prepare_arrays(test_records)

    if len(X_val) == 0:
        # Carve validation by sample_id from train if validation/ folder is empty
        gss = GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=42)
        tr_i, va_i = next(gss.split(X_train, groups=np.array([r["sample_id"] for r in train_records[:len(X_train)]])))
        X_val, y_val, reg_val = X_train[va_i], y_train[va_i], reg_train[va_i]
        X_train, y_train, reg_train = X_train[tr_i], y_train[tr_i], reg_train[tr_i]

    classifier = build_mobilenetv2_classifier(num_classes=len(SOIL_CLASSES))
    early_stop = tf.keras.callbacks.EarlyStopping(monitor="val_loss", patience=4, restore_best_weights=True)
    classifier.fit(
        X_train, y_train,
        validation_data=(X_val, y_val),
        epochs=20,
        batch_size=16,
        callbacks=[early_stop],
        verbose=1,
    )
    classifier.save(MODEL_PATH)

    # Classification evaluation
    eval_X = X_test if len(X_test) > 0 else X_val
    eval_y = y_test if len(X_test) > 0 else y_val
    probs = classifier.predict(eval_X, verbose=0)
    preds = np.argmax(probs, axis=1)
    acc = float(accuracy_score(eval_y, preds))
    prec, rec, f1, _ = precision_recall_fscore_support(eval_y, preds, average="weighted", zero_division=0)

    # Separate calibrated regression model (only if >= 20 paired numeric moisture labels exist)
    valid_tr_reg = ~np.isnan(reg_train)
    valid_val_reg = ~np.isnan(reg_val)
    calibrated_reg = False
    reg_metrics: dict[str, Any] = {"available": False, "mae": None, "rmse": None}

    if int(np.sum(valid_tr_reg)) >= 20 and int(np.sum(valid_val_reg)) >= 4:
        regressor = build_mobilenetv2_regressor()
        reg_es = tf.keras.callbacks.EarlyStopping(monitor="val_loss", patience=4, restore_best_weights=True)
        regressor.fit(
            X_train[valid_tr_reg], reg_train[valid_tr_reg],
            validation_data=(X_val[valid_val_reg], reg_val[valid_val_reg]),
            epochs=25,
            batch_size=16,
            callbacks=[reg_es],
            verbose=1,
        )
        regressor.save(REG_MODEL_PATH)
        valid_ev_reg = ~np.isnan(reg_test) if len(X_test) > 0 else valid_val_reg
        ev_reg_X = X_test[valid_ev_reg] if len(X_test) > 0 else X_val[valid_val_reg]
        ev_reg_y = reg_test[valid_ev_reg] if len(X_test) > 0 else reg_val[valid_val_reg]
        if len(ev_reg_X) > 0:
            reg_preds = np.clip(regressor.predict(ev_reg_X, verbose=0).flatten(), 0.0, 100.0)
            mae = float(mean_absolute_error(ev_reg_y, reg_preds))
            rmse = float(np.sqrt(mean_squared_error(ev_reg_y, reg_preds)))
            calibrated_reg = True
            reg_metrics = {"available": True, "mae": round(mae, 3), "rmse": round(rmse, 3)}

    meta = {
        "model_version": "mobilenetv2-soil-v1",
        "classes": SOIL_CLASSES,
        "input_size": list(IMG_SIZE),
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
    print("Saved classifier to", MODEL_PATH)
    print(json.dumps(meta, indent=2))
    return meta


if __name__ == "__main__":
    try:
        train()
    except RuntimeError as exc:
        print(f"TRAINING BLOCKED: {exc}", file=sys.stderr)
        sys.exit(1)
