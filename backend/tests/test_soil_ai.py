"""Tests for lightweight Pillow/NumPy/scikit-learn soil image analysis, SQLite, and no-random-soil invariant."""
import io
import json
import sys
from pathlib import Path

import joblib
import numpy as np
from PIL import Image
from sklearn.ensemble import GradientBoostingRegressor, RandomForestClassifier

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import create_app
from app.services.sqlite_service import SQLiteSoilService
from predict import SoilMoisturePredictor
from soil_image_utils import extract_soil_visual_features, validate_and_preprocess_bytes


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
    if r1["soil_moisture_source"] == "NOT_ANALYZED":
        assert r1["soil_moisture_pct"] is None
        assert r2["soil_moisture_pct"] is None


def test_invalid_image_validation_errors():
    app = create_app()
    client = app.test_client()

    r_empty = client.post("/predict")
    assert r_empty.status_code == 400
    assert r_empty.get_json()["error_code"] == "NO_IMAGE_SELECTED"

    r_txt = client.post("/predict", data={"image": (io.BytesIO(b"hello world"), "notes.txt")})
    assert r_txt.status_code == 400
    assert r_txt.get_json()["error_code"] == "INVALID_IMAGE"

    blank = io.BytesIO()
    Image.new("RGB", (128, 128), (128, 128, 128)).save(blank, format="PNG")
    blank.seek(0)
    r_blank = client.post("/predict", data={"image": (blank, "blank.png")})
    assert r_blank.status_code == 400
    assert r_blank.get_json()["error_code"] == "INVALID_IMAGE"


def test_lightweight_cv_heuristic_sqlite_and_thresholds(tmp_path, monkeypatch):
    from app.routes import soil_ai as soil_ai_route

    test_predictor = SoilMoisturePredictor(
        model_path=tmp_path / "missing.joblib",
        reg_model_path=tmp_path / "missing_reg.joblib",
        meta_path=tmp_path / "missing_meta.json",
    )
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
    assert 5.0 <= dry_json["analysis"]["moisture_percentage"] <= 35.0
    assert dry_json["analysis"]["irrigation_status"] == "IRRIGATION REQUIRED"
    assert dry_json["analysis"]["model_version"] == "pillow-numpy-cv-v1"

    # Dark wet soil -> VERY WET SOIL -> STOP IRRIGATION
    wet_res = client.post("/predict", data={"image": (io.BytesIO(_make_soil_png((32, 26, 22))), "wet_sample.png")})
    assert wet_res.status_code == 200
    wet_json = wet_res.get_json()
    assert wet_json["analysis"]["predicted_condition"] == "VERY WET SOIL"
    assert wet_json["analysis"]["moisture_percentage"] >= 70.0
    assert wet_json["analysis"]["irrigation_status"] == "STOP IRRIGATION"

    latest = client.get("/latest").get_json()
    assert latest["latest"]["image_filename"] == "wet_sample.png"
    hist = client.get("/history?range=daily").get_json()
    assert hist["count"] == 2

    s_res = client.post("/settings", json={"crop_type": "Rice / Paddy", "soil_type": "Sandy Loam"})
    assert s_res.status_code == 200
    assert s_res.get_json()["thresholds"]["effective_min_pct"] == 58.0


def test_sklearn_joblib_pipeline_inference(tmp_path):
    samples = [
        ((220, 195, 165), 0, 16.0),
        ((165, 130, 95), 1, 38.0),
        ((105, 80, 58), 2, 62.0),
        ((34, 28, 22), 3, 86.0),
    ]
    X, y, r = [], [], []
    for rgb, cls, pct in samples:
        for _ in range(3):
            rgb01, _ = validate_and_preprocess_bytes(_make_soil_png(rgb), filename="s.png")
            vec, _ = extract_soil_visual_features(rgb01)
            X.append(vec)
            y.append(cls)
            r.append(pct)

    clf = RandomForestClassifier(n_estimators=20, random_state=42).fit(X, y)
    reg = GradientBoostingRegressor(n_estimators=20, random_state=42).fit(X, r)
    clf_path = tmp_path / "soil_model.joblib"
    reg_path = tmp_path / "soil_regression_model.joblib"
    meta_path = tmp_path / "soil_model_meta.json"
    joblib.dump(clf, clf_path)
    joblib.dump(reg, reg_path)
    meta_path.write_text(json.dumps({"model_version": "sklearn-soil-test-v1", "calibrated_regression": True}))

    pred = SoilMoisturePredictor(model_path=clf_path, reg_model_path=reg_path, meta_path=meta_path)
    out = pred.predict_bytes(_make_soil_png((34, 28, 22)), filename="wet.png", confidence_threshold=0.4)
    assert out["predicted_condition"] == "VERY WET SOIL"
    assert out["calibrated_regression_used"] is True
    assert out["moisture_percentage"] >= 70.0
    assert out["model_version"] == "sklearn-soil-test-v1"
