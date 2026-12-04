"""AI soil image analysis, history, latest result, and crop/soil threshold endpoints.

Exposes the required root endpoints:
  POST /predict
  GET  /history
  GET  /latest
  POST /settings
and `/api/soil/*` aliases for clean frontend proxy integration.
"""
from __future__ import annotations

from flask import Blueprint, jsonify, request
from werkzeug.utils import secure_filename

from app.services.alert_service import record_image_analysis_failure_alert
from app.services.firebase_service import firebase_service, utc_now_iso
from app.services.simulation_service import simulation_service
from app.services.soil_decision_service import (
    CROP_PROFILES,
    SOIL_MODIFIERS,
    compute_effective_thresholds,
    evaluate_irrigation_decision,
)
from app.services.sqlite_service import sqlite_soil_service
from predict import LowConfidenceError, ModelUnavailableError, soil_predictor
from soil_image_utils import ImageValidationError

soil_ai_bp = Blueprint("soil_ai", __name__)


@soil_ai_bp.post("/predict")
@soil_ai_bp.post("/api/soil/predict")
def predict_soil_image():
    file = request.files.get("image") or request.files.get("file")
    if file is None or not file.filename:
        msg = "No soil image selected. Please upload or capture a JPG, JPEG, PNG, or WEBP image."
        record_image_analysis_failure_alert(msg)
        return jsonify({"error": msg, "error_code": "NO_IMAGE_SELECTED"}), 400

    filename = secure_filename(file.filename) or "captured_soil.jpg"
    raw_bytes = file.read()
    cfg = firebase_service.get_config()
    conf_thresh = float(cfg.get("low_confidence_threshold", 0.55))

    try:
        prediction = soil_predictor.predict_bytes(
            raw_bytes,
            filename=filename,
            confidence_threshold=conf_thresh,
        )
    except ImageValidationError as exc:
        record_image_analysis_failure_alert(str(exc))
        return jsonify({"error": str(exc), "error_code": "INVALID_IMAGE"}), 400
    except ModelUnavailableError as exc:
        record_image_analysis_failure_alert(str(exc))
        return jsonify({
            "error": str(exc),
            "error_code": "AI_MODEL_UNAVAILABLE",
            "model_status": soil_predictor.status(),
        }), 503
    except LowConfidenceError as exc:
        record_image_analysis_failure_alert(str(exc))
        return jsonify({"error": str(exc), "error_code": "LOW_CONFIDENCE_PREDICTION"}), 422
    except Exception as exc:
        msg = f"Image processing failure: {exc}"
        record_image_analysis_failure_alert(msg)
        return jsonify({"error": msg, "error_code": "IMAGE_PROCESSING_FAILED"}), 500

    decision = evaluate_irrigation_decision(
        predicted_condition=prediction["predicted_condition"],
        moisture_percentage=prediction["moisture_percentage"],
        cfg=cfg,
    )

    ts = utc_now_iso()
    saved = sqlite_soil_service.save_analysis({
        "image_filename": filename,
        "analysis_timestamp": ts,
        "predicted_condition": prediction["predicted_condition"],
        "moisture_percentage": prediction["moisture_percentage"],
        "classification_confidence": prediction["classification_confidence"],
        "irrigation_status": decision["irrigation_status"],
        "model_version": prediction["model_version"],
        "crop_type": decision["thresholds"]["crop_type"],
        "soil_type": decision["thresholds"]["soil_type"],
        "recommendation_detail": decision["recommendation_detail"],
    })

    # Immediately synchronize Digital Twin reading & alerts with the new AI result
    twin_reading = simulation_service.step()

    return jsonify({
        "status": "ok",
        "analysis": saved,
        "class_probabilities": prediction["class_probabilities"],
        "calibrated_regression_used": prediction["calibrated_regression_used"],
        "image_meta": prediction["image_meta"],
        "decision": decision,
        "twin_reading": twin_reading,
    })


@soil_ai_bp.get("/latest")
@soil_ai_bp.get("/api/soil/latest")
def get_latest_soil_analysis():
    cfg = firebase_service.get_config()
    latest = sqlite_soil_service.get_latest()
    thresholds = compute_effective_thresholds(cfg)
    return jsonify({
        "latest": latest,
        "model_status": soil_predictor.status(),
        "thresholds": thresholds,
        "crop_options": list(CROP_PROFILES.keys()),
        "soil_options": list(SOIL_MODIFIERS.keys()),
    })


@soil_ai_bp.get("/history")
@soil_ai_bp.get("/api/soil/history")
def get_soil_history():
    limit = min(500, max(1, int(request.args.get("limit", "100"))))
    range_filter = request.args.get("range", "all").lower()
    if range_filter not in ("all", "daily", "weekly"):
        range_filter = "all"
    records = sqlite_soil_service.get_history(limit=limit, range_filter=range_filter)
    return jsonify({"count": len(records), "range": range_filter, "records": records})


@soil_ai_bp.post("/settings")
@soil_ai_bp.post("/api/soil/settings")
def update_soil_thresholds():
    body = request.get_json(silent=True) or {}
    allowed_keys = {
        "crop_type",
        "soil_type",
        "use_custom_thresholds",
        "soil_moisture_min",
        "soil_moisture_target",
        "waterlogging_threshold",
        "low_confidence_threshold",
    }
    updates = {k: v for k, v in body.items() if k in allowed_keys}
    cfg = firebase_service.update_config(updates)
    thresholds = compute_effective_thresholds(cfg)
    # Re-evaluate Digital Twin alerts & irrigation decision if a soil analysis already exists
    simulation_service.step()
    return jsonify({"status": "ok", "config": cfg, "thresholds": thresholds})
