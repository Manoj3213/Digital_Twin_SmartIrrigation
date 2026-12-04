"""Basic API & safety interlock tests for Solar AWH Digital Twin."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import create_app


def test_health_and_simulation_endpoints():
    app = create_app()
    client = app.test_client()

    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.get_json()["status"] == "healthy"

    latest = client.get("/api/sensors/latest")
    assert latest.status_code == 200
    data = latest.get_json()
    assert data["data_mode"] == "simulation"
    assert data["reading"]["is_hardware_data"] is False

    pred = client.get("/api/predictions")
    assert pred.status_code == 200
    pdata = pred.get_json()
    assert "predicted_24h_water_liters" in pdata
    assert len(pdata["horizon"]["labels"]) == 8


def test_predictions_recover_from_corrupt_joblib(tmp_path, monkeypatch):
    from app.config import Config
    from app.ai.predictor import ai_predictor

    bad_dir = tmp_path / "ai_models"
    bad_dir.mkdir(parents=True, exist_ok=True)
    (bad_dir / "awh_yield_model.joblib").write_bytes(b"incompatible-sklearn-pickle")
    (bad_dir / "soil_moisture_model.joblib").write_bytes(b"incompatible-sklearn-pickle")
    (bad_dir / "metrics.json").write_text("{}", encoding="utf-8")

    monkeypatch.setattr(Config, "AI_MODEL_DIR", bad_dir)
    monkeypatch.setattr(ai_predictor, "_awh_model", None)
    monkeypatch.setattr(ai_predictor, "_soil_model", None)

    app = create_app()
    client = app.test_client()
    pred = client.get("/api/predictions")
    assert pred.status_code == 200
    pdata = pred.get_json()
    assert "predicted_24h_water_liters" in pdata
    assert (bad_dir / "awh_yield_model.joblib").stat().st_size < 2_000_000


def test_low_tank_safety_interlock():
    app = create_app()
    client = app.test_client()

    client.post("/api/sensors/simulate/scenario", json={"scenario": "low_tank"})
    ctrl = client.post("/api/irrigation/control", json={"pump_on": True})
    assert ctrl.status_code == 409
    assert ctrl.get_json()["ok"] is False
