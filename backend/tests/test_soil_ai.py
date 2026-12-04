"""Tests for AI-Based Soil Moisture Detection, SQLite persistence, and no-random-soil invariant."""
import io
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import create_app
from app.services.sqlite_service import SQLiteSoilService
from predict import SoilMoisturePredictor


def _make_soil_png(rgb_tuple: tuple[int, int, int], size=(128, 128)) -> bytes:
    rng = np.random.default_rng(7)
    base = np.full((size[1], size[0], 3), rgb_tuple, dtype=np.int16)
    texture = rng.integers(-25, 26, size=(size[1], size[0], 3), dtype=np.int16)
    arr = np.clip(base + texture, 0, 255).astype(np.uint8)
    buf = io.BytesIO()
    Image.fromarray(arr, mode="RGB").save(buf, format="PNG")
    return buf.getvalue()


def test_no_random_soil_moisture_generated():
    app = create_app()
    client = app.test_client()

    r1 = client.get("/api/sensors/latest?advance=true").get_json()["reading"]
    r2 = client.get("/api/sensors/latest?advance=true").get_json()["reading"]
    assert r1["soil_moisture_source"] in ("NOT_ANALYZED", "AI_SOIL_IMAGE")
    # Without an AI image analysis, soil_moisture_pct must remain None (never randomly invented)
    if r1["soil_moisture_source"] == "NOT_ANALYZED":
        assert r1["soil_moisture_pct"] is None
        assert r2["soil_moisture_pct"] is None


def test_invalid_image_and_missing_model_errors():
    app = create_app()
    client = app.test_client()

    # 1. No image selected
    r_empty = client.post("/predict")
    assert r_empty.status_code == 400
    assert r_empty.get_json()["error_code"] == "NO_IMAGE_SELECTED"

    # 2. Invalid file format
    r_txt = client.post("/predict", data={"image": (io.BytesIO(b"hello world"), "notes.txt")})
    assert r_txt.status_code == 400
    assert r_txt.get_json()["error_code"] == "INVALID_IMAGE"

    # 3. Blank uniform frame rejected
    blank = io.BytesIO()
    Image.new("RGB", (128, 128), (128, 128, 128)).save(blank, format="PNG")
    blank.seek(0)
    r_blank = client.post("/predict", data={"image": (blank, "blank.png")})
    assert r_blank.status_code == 400
    assert r_blank.get_json()["error_code"] == "INVALID_IMAGE"

    # 4. Missing trained soil_model.keras returns 503 instead of random values
    r_nomodel = client.post("/predict", data={"image": (io.BytesIO(_make_soil_png((170, 120, 80))), "dry.png")})
    assert r_nomodel.status_code == 503
    assert r_nomodel.get_json()["error_code"] == "AI_MODEL_UNAVAILABLE"


def test_keras_pipeline_sqlite_and_thresholds(tmp_path, monkeypatch):
    import tensorflow as tf
    from app.routes import soil_ai as soil_ai_route

    # Build a deterministic smoke-test Keras model in tmp_path (never saved as backend/soil_model.keras)
    # Classifies brightness: bright -> DRY SOIL (0), mid -> MODERATELY MOIST (1), dark -> VERY WET (3)
    inputs = tf.keras.Input(shape=(224, 224, 3))
    pooled = tf.keras.layers.GlobalAveragePooling2D()(inputs)
    # Use a simple Lambda-free linear layer mapping mean RGB to 4 logits
    dense = tf.keras.layers.Dense(4, use_bias=True)
    outputs = tf.keras.layers.Activation("softmax")(dense(pooled))
    model = tf.keras.Model(inputs, outputs)
    w = np.array([
        [6.0, 0.0, -3.0, -6.0],
        [6.0, 0.0, -3.0, -6.0],
        [6.0, 0.0, -3.0, -6.0],
    ], dtype=np.float32)
    b = np.array([0.0, 2.5, 0.0, 0.0], dtype=np.float32)
    dense.set_weights([w, b])

    model_path = tmp_path / "soil_model.keras"
    meta_path = tmp_path / "soil_model_meta.json"
    model.save(model_path)
    meta_path.write_text(json.dumps({"model_version": "test-smoke-v1", "calibrated_regression": False}))

    test_predictor = SoilMoisturePredictor(model_path=model_path, reg_model_path=tmp_path / "missing_reg.keras", meta_path=meta_path)
    test_db = SQLiteSoilService(db_path=tmp_path / "irrigation_test.db")

    monkeypatch.setattr(soil_ai_route, "soil_predictor", test_predictor)
    monkeypatch.setattr(soil_ai_route, "sqlite_soil_service", test_db)

    app = create_app()
    client = app.test_client()

    # Dry bright soil -> DRY SOIL -> IRRIGATION REQUIRED
    dry_res = client.post("/predict", data={"image": (io.BytesIO(_make_soil_png((215, 195, 165))), "dry_sample.png")})
    assert dry_res.status_code == 200
    dry_json = dry_res.get_json()
    assert dry_json["analysis"]["predicted_condition"] == "DRY SOIL"
    assert dry_json["analysis"]["moisture_percentage"] is None  # uncalibrated -> never invented
    assert dry_json["analysis"]["irrigation_status"] == "IRRIGATION REQUIRED"

    # Dark wet soil -> VERY WET SOIL -> STOP IRRIGATION
    wet_res = client.post("/predict", data={"image": (io.BytesIO(_make_soil_png((32, 26, 22))), "wet_sample.png")})
    assert wet_res.status_code == 200
    wet_json = wet_res.get_json()
    assert wet_json["analysis"]["predicted_condition"] == "VERY WET SOIL"
    assert wet_json["analysis"]["irrigation_status"] == "STOP IRRIGATION"

    # Verify /latest & /history SQLite storage
    latest = client.get("/latest").get_json()
    assert latest["latest"]["image_filename"] == "wet_sample.png"
    hist = client.get("/history?range=daily").get_json()
    assert hist["count"] == 2

    # Verify POST /settings crop & soil thresholds
    s_res = client.post("/settings", json={"crop_type": "Rice / Paddy", "soil_type": "Sandy Loam"})
    assert s_res.status_code == 200
    assert s_res.get_json()["thresholds"]["effective_min_pct"] == 58.0
