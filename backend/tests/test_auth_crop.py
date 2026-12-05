"""Tests for Farmer Mobile+OTP authentication and Crop Suitability analysis."""
import io
import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import create_app


def test_farmer_mobile_otp_flow():
    app = create_app()
    client = app.test_client()

    bad = client.post("/api/auth/request-otp", json={"mobile": "123"})
    assert bad.status_code == 400

    req = client.post("/api/auth/request-otp", json={"mobile": "9876543210", "name": "Ramesh"})
    assert req.status_code == 200
    otp = req.get_json()["demo_otp"]
    assert len(otp) == 6

    wrong = client.post("/api/auth/verify-otp", json={"mobile": "9876543210", "otp": "000000"})
    assert wrong.status_code == 401

    ok = client.post("/api/auth/verify-otp", json={"mobile": "9876543210", "otp": otp})
    assert ok.status_code == 200
    token = ok.get_json()["token"]

    sess = client.get("/api/auth/session", headers={"Authorization": f"Bearer {token}"})
    assert sess.status_code == 200
    assert sess.get_json()["authenticated"] is True
    assert sess.get_json()["farmer"]["name"] == "Ramesh"


def test_crop_suitability_image_and_recommendations():
    app = create_app()
    client = app.test_client()

    buf = io.BytesIO()
    Image.new("RGB", (128, 128), (60, 140, 50)).save(buf, format="PNG")
    buf.seek(0)

    res = client.post(
        "/api/crop-suitability/analyze",
        data={
            "image": (buf, "leaf.png"),
            "avg_temp_c": "30.0",
            "total_rainfall_mm": "35.0",
            "soil_o2_pct": "18.0",
            "nitrogen_mg_kg": "55",
            "phosphorus_mg_kg": "32",
            "potassium_mg_kg": "50",
            "ph": "6.8",
        },
        content_type="multipart/form-data",
    )
    assert res.status_code == 200
    body = res.get_json()
    assert body["visual_analysis"]["visual_sample_type"] == "Plant / Leaf Canopy Detected"
    assert len(body["recommended_crops"]) >= 5
    assert body["recommended_crops"][0]["suitability_score"] >= body["recommended_crops"][-1]["suitability_score"]


def test_weather_429_fallback_and_cache(monkeypatch):
    import requests
    from app.routes import crop_suitability as cs_route

    cs_route._WEATHER_CACHE.clear()

    def raise_429(*args, **kwargs):
        raise requests.HTTPError("429 Client Error: Too Many Requests")

    monkeypatch.setattr(cs_route.requests, "get", raise_429)

    app = create_app()
    client = app.test_client()
    res = client.get("/api/crop-suitability/weather?lat=14.6819&lon=77.6006")
    assert res.status_code == 200
    data = res.get_json()
    assert data["source"] == "CLIMATE_BASELINE_FALLBACK"
    assert len(data["historical_30d"]["dates"]) == 30
    assert data["historical_30d"]["avg_temp_c"] > 10.0


def test_image_upload_estimates_chemical_properties():
    app = create_app()
    client = app.test_client()

    buf = io.BytesIO()
    Image.new("RGB", (128, 128), (60, 145, 48)).save(buf, format="PNG")
    raw = buf.getvalue()

    est_res = client.post(
        "/api/crop-suitability/estimate-from-image",
        data={"image": (io.BytesIO(raw), "leaf.png")},
        content_type="multipart/form-data",
    )
    assert est_res.status_code == 200
    est_props = est_res.get_json()["estimated_chemical_properties"]
    assert est_props["soil_o2_pct"] > 0
    assert est_props["nitrogen_mg_kg"] > 0
    assert est_props["phosphorus_mg_kg"] > 0
    assert est_props["potassium_mg_kg"] > 0
    assert est_props["ph"] > 0

    an_res = client.post(
        "/api/crop-suitability/analyze",
        data={
            "image": (io.BytesIO(raw), "leaf.png"),
            "avg_temp_c": "29.0",
            "total_rainfall_mm": "55.0",
            "soil_o2_pct": "0",
            "nitrogen_mg_kg": "0",
            "phosphorus_mg_kg": "0",
            "potassium_mg_kg": "0",
            "ph": "0",
        },
        content_type="multipart/form-data",
    )
    assert an_res.status_code == 200
    used = an_res.get_json()["chemical_properties_used"]
    assert used["source"] == "AI_IMAGE_VISUAL_ESTIMATE"
    assert used["nitrogen_mg_kg"] == est_props["nitrogen_mg_kg"]
