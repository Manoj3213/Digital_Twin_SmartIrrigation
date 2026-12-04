"""Historical analytics summary & CSV/JSON sensor report export."""
from __future__ import annotations

import csv
import io
from flask import Blueprint, Response, jsonify, request
from app.services.firebase_service import firebase_service

analytics_bp = Blueprint("analytics", __name__, url_prefix="/api/analytics")


@analytics_bp.get("/summary")
def get_summary():
    limit = min(500, max(10, int(request.args.get("limit", "100"))))
    source = request.args.get("source")
    items = firebase_service.get_history(limit=limit, data_source=source)
    if not items:
        return jsonify({"count": 0, "summary": None, "readings": []})

    def _avg(key: str) -> float | None:
        vals = [float(r[key]) for r in items if r.get(key) is not None]
        return round(sum(vals) / len(vals), 2) if vals else None

    def _max(key: str) -> float | None:
        vals = [float(r[key]) for r in items if r.get(key) is not None]
        return round(max(vals), 2) if vals else None

    def _min(key: str) -> float | None:
        vals = [float(r[key]) for r in items if r.get(key) is not None]
        return round(min(vals), 2) if vals else None

    summary = {
        "avg_temperature_c": _avg("temperature_c"),
        "avg_humidity_pct": _avg("humidity_pct"),
        "avg_soil_moisture_pct": _avg("soil_moisture_pct"),
        "min_soil_moisture_pct": _min("soil_moisture_pct"),
        "avg_solar_power_w": _avg("solar_power_w"),
        "peak_solar_power_w": _max("solar_power_w"),
        "avg_battery_pct": _avg("battery_level_pct"),
        "latest_water_collected_l": round(float(items[-1].get("water_collected_liters", 0.0)), 2),
        "latest_tank_level_pct": round(float(items[-1].get("tank_level_pct", 0.0)), 1),
    }
    return jsonify({"count": len(items), "summary": summary, "readings": items})


@analytics_bp.get("/export")
def export_report():
    fmt = request.args.get("format", "csv").lower()
    source = request.args.get("source")
    items = firebase_service.get_history(limit=500, data_source=source)

    if fmt == "json":
        return jsonify({"count": len(items), "readings": items})

    buf = io.StringIO()
    fields = [
        "timestamp", "device_id", "data_source", "temperature_c", "humidity_pct",
        "dew_point_c", "soil_moisture_pct", "solar_power_w", "battery_level_pct",
        "water_collected_liters", "water_tank_liters", "tank_level_pct", "awh_rate_lph", "pump_on",
    ]
    writer = csv.DictWriter(buf, fieldnames=fields, extrasaction="ignore")
    writer.writeheader()
    for row in items:
        writer.writerow(row)

    return Response(
        buf.getvalue(),
        mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=solar_awh_sensor_report.csv"},
    )
