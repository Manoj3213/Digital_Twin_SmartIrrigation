"""Map-based historical weather, visual soil/plant image cues, chemical NPK/O2 profile, and crop suitability recommendations."""
from __future__ import annotations

import io
import math
import time
from datetime import date, timedelta
from typing import Any

import numpy as np
import requests
from flask import Blueprint, jsonify, request
from PIL import Image

crop_suitability_bp = Blueprint("crop_suitability", __name__, url_prefix="/api/crop-suitability")

CROP_KNOWLEDGE_BASE = [
    {
        "crop": "Pearl Millet (Bajra)",
        "temp_min": 22, "temp_max": 39,
        "rain_30d_min": 15, "rain_30d_max": 220,
        "ph_min": 5.5, "ph_max": 8.0,
        "n_min": 40, "p_min": 20, "k_min": 30, "o2_min": 14,
        "water_need": "Low",
        "notes": "Ideal for semi-arid rain-fed plots; pairs efficiently with solar AWH drip pulses.",
    },
    {
        "crop": "Sorghum (Jowar)",
        "temp_min": 20, "temp_max": 38,
        "rain_30d_min": 20, "rain_30d_max": 240,
        "ph_min": 5.5, "ph_max": 8.2,
        "n_min": 45, "p_min": 22, "k_min": 35, "o2_min": 14,
        "water_need": "Low–Moderate",
        "notes": "Drought-resilient grain suited to red loam & black soils with moderate moisture.",
    },
    {
        "crop": "Groundnut (Peanut)",
        "temp_min": 22, "temp_max": 35,
        "rain_30d_min": 35, "rain_30d_max": 260,
        "ph_min": 5.8, "ph_max": 7.5,
        "n_min": 30, "p_min": 30, "k_min": 40, "o2_min": 17,
        "water_need": "Moderate",
        "notes": "Requires well-aerated sandy/red loam (high soil O₂) and balanced phosphorus.",
    },
    {
        "crop": "Maize (Sweetcorn)",
        "temp_min": 18, "temp_max": 34,
        "rain_30d_min": 50, "rain_30d_max": 320,
        "ph_min": 5.5, "ph_max": 7.5,
        "n_min": 80, "p_min": 35, "k_min": 50, "o2_min": 16,
        "water_need": "Moderate–High",
        "notes": "Strong yield with adequate nitrogen & scheduled drip irrigation.",
    },
    {
        "crop": "Red Gram (Pigeon Pea)",
        "temp_min": 21, "temp_max": 37,
        "rain_30d_min": 25, "rain_30d_max": 250,
        "ph_min": 5.5, "ph_max": 7.8,
        "n_min": 25, "p_min": 28, "k_min": 30, "o2_min": 15,
        "water_need": "Low–Moderate",
        "notes": "Deep-rooted legume that fixes atmospheric nitrogen in semi-arid regions.",
    },
    {
        "crop": "Tomato / Drip Vegetables",
        "temp_min": 18, "temp_max": 32,
        "rain_30d_min": 40, "rain_30d_max": 220,
        "ph_min": 5.8, "ph_max": 7.2,
        "n_min": 75, "p_min": 40, "k_min": 70, "o2_min": 17,
        "water_need": "High (Precision Drip)",
        "notes": "High-value crop best grown with controlled solar-AWH drip and rich P/K nutrition.",
    },
    {
        "crop": "Rice (Paddy)",
        "temp_min": 20, "temp_max": 35,
        "rain_30d_min": 140, "rain_30d_max": 600,
        "ph_min": 5.0, "ph_max": 7.5,
        "n_min": 90, "p_min": 35, "k_min": 50, "o2_min": 8,
        "water_need": "Very High",
        "notes": "Requires abundant rainfall/water supply; not recommended for scarce AWH-only drylands.",
    },
]


_WEATHER_CACHE: dict[tuple[float, float], tuple[float, dict[str, Any]]] = {}
_WEATHER_CACHE_TTL_SEC = 1800  # 30-minute cache per ~1km grid cell


def _fetch_open_meteo(lat: float, lon: float, start_d: date, end_d: date) -> dict[str, Any]:
    cur_resp = requests.get(
        "https://api.open-meteo.com/v1/forecast",
        params={
            "latitude": lat,
            "longitude": lon,
            "current": "temperature_2m,relative_humidity_2m,rain,soil_moisture_0_to_1cm",
            "timezone": "auto",
        },
        timeout=8,
    )
    cur_resp.raise_for_status()
    cur_json = cur_resp.json().get("current", {})

    hist_resp = requests.get(
        "https://archive-api.open-meteo.com/v1/archive",
        params={
            "latitude": lat,
            "longitude": lon,
            "start_date": start_d.isoformat(),
            "end_date": end_d.isoformat(),
            "daily": "temperature_2m_mean,relative_humidity_2m_mean,precipitation_sum",
            "timezone": "auto",
        },
        timeout=10,
    )
    hist_resp.raise_for_status()
    daily = hist_resp.json().get("daily", {})

    temps = [t for t in (daily.get("temperature_2m_mean") or []) if t is not None]
    hums = [h for h in (daily.get("relative_humidity_2m_mean") or []) if h is not None]
    rains = [r for r in (daily.get("precipitation_sum") or []) if r is not None]

    return {
        "source": "OPEN_METEO_LIVE",
        "latitude": round(lat, 4),
        "longitude": round(lon, 4),
        "current": {
            "temperature_c": cur_json.get("temperature_2m"),
            "humidity_pct": cur_json.get("relative_humidity_2m"),
            "rain_mm": cur_json.get("rain"),
            "satellite_surface_soil_moisture_m3m3": cur_json.get("soil_moisture_0_to_1cm"),
        },
        "historical_30d": {
            "dates": daily.get("time") or [],
            "temp_mean_c": daily.get("temperature_2m_mean") or [],
            "humidity_mean_pct": daily.get("relative_humidity_2m_mean") or [],
            "precipitation_mm": daily.get("precipitation_sum") or [],
            "avg_temp_c": round(sum(temps) / len(temps), 1) if temps else 29.0,
            "avg_humidity_pct": round(sum(hums) / len(hums), 1) if hums else 60.0,
            "total_rainfall_mm": round(sum(rains), 1) if rains else 0.0,
        },
    }


def _fetch_nasa_power(lat: float, lon: float, start_d: date, end_d: date) -> dict[str, Any]:
    """Secondary live satellite agroclimatology source when Open-Meteo is rate-limited (HTTP 429)."""
    nasa_end = date.today() - timedelta(days=4)
    nasa_start = nasa_end - timedelta(days=29)
    resp = requests.get(
        "https://power.larc.nasa.gov/api/temporal/daily/point",
        params={
            "parameters": "T2M,RH2M,PRECTOTCORR",
            "community": "AG",
            "longitude": round(lon, 4),
            "latitude": round(lat, 4),
            "start": nasa_start.strftime("%Y%m%d"),
            "end": nasa_end.strftime("%Y%m%d"),
            "format": "JSON",
        },
        timeout=10,
    )
    resp.raise_for_status()
    params = resp.json().get("properties", {}).get("parameter", {})
    t_map = params.get("T2M", {})
    rh_map = params.get("RH2M", {})
    p_map = params.get("PRECTOTCORR", {})

    dates, temps, hums, rains = [], [], [], []
    for key in sorted(t_map.keys()):
        tv, rv, pv = t_map.get(key, -999), rh_map.get(key, -999), p_map.get(key, -999)
        if tv <= -900 or rv <= -900 or pv <= -900:
            continue
        dates.append(f"{key[:4]}-{key[4:6]}-{key[6:8]}")
        temps.append(round(float(tv), 1))
        hums.append(round(float(rv), 1))
        rains.append(round(float(pv), 1))

    if not temps:
        raise RuntimeError("Empty NASA POWER weather response")

    return {
        "source": "NASA_POWER_LIVE",
        "latitude": round(lat, 4),
        "longitude": round(lon, 4),
        "current": {
            "temperature_c": temps[-1],
            "humidity_pct": hums[-1],
            "rain_mm": rains[-1],
            "satellite_surface_soil_moisture_m3m3": None,
        },
        "historical_30d": {
            "dates": dates,
            "temp_mean_c": temps,
            "humidity_mean_pct": hums,
            "precipitation_mm": rains,
            "avg_temp_c": round(sum(temps) / len(temps), 1),
            "avg_humidity_pct": round(sum(hums) / len(hums), 1),
            "total_rainfall_mm": round(sum(rains), 1),
        },
    }


def _offline_climate_baseline(lat: float, lon: float, start_d: date) -> dict[str, Any]:
    """Deterministic latitude-based regional baseline if external weather APIs are unreachable or rate-limited."""
    lat_factor = max(0.0, 1.0 - abs(lat) / 55.0)
    base_temp = round(18.0 + 13.5 * lat_factor, 1)
    base_rh = round(54.0 + 10.0 * math.sin(abs(lon) * 0.1), 1)
    dates, temps, hums, rains = [], [], [], []
    for i in range(30):
        d = start_d + timedelta(days=i)
        dates.append(d.isoformat())
        temps.append(round(base_temp + 1.4 * math.sin(i * 0.45), 1))
        hums.append(round(max(30.0, min(88.0, base_rh + 6.0 * math.cos(i * 0.35))), 1))
        rains.append(round(3.5 if i % 7 == 0 else 0.4, 1))
    return {
        "source": "CLIMATE_BASELINE_FALLBACK",
        "notice": "External weather API is temporarily rate-limited or offline. Displaying regional climate baseline; you may edit weather values below.",
        "latitude": round(lat, 4),
        "longitude": round(lon, 4),
        "current": {
            "temperature_c": temps[-1],
            "humidity_pct": hums[-1],
            "rain_mm": rains[-1],
            "satellite_surface_soil_moisture_m3m3": None,
        },
        "historical_30d": {
            "dates": dates,
            "temp_mean_c": temps,
            "humidity_mean_pct": hums,
            "precipitation_mm": rains,
            "avg_temp_c": round(sum(temps) / len(temps), 1),
            "avg_humidity_pct": round(sum(hums) / len(hums), 1),
            "total_rainfall_mm": round(sum(rains), 1),
        },
    }


@crop_suitability_bp.get("/weather")
def fetch_location_weather():
    lat = float(request.args.get("lat", "14.6819"))  # Default: Anantapur, Andhra Pradesh
    lon = float(request.args.get("lon", "77.6006"))
    cache_key = (round(lat, 2), round(lon, 2))
    now_ts = time.time()
    cached = _WEATHER_CACHE.get(cache_key)
    if cached and (now_ts - cached[0]) < _WEATHER_CACHE_TTL_SEC:
        return jsonify({**cached[1], "latitude": round(lat, 4), "longitude": round(lon, 4), "cached": True})

    end_d = date.today() - timedelta(days=2)
    start_d = end_d - timedelta(days=29)

    for fetcher in (
        lambda: _fetch_open_meteo(lat, lon, start_d, end_d),
        lambda: _fetch_nasa_power(lat, lon, start_d, end_d),
    ):
        try:
            payload = fetcher()
            _WEATHER_CACHE[cache_key] = (now_ts, payload)
            return jsonify(payload)
        except Exception:
            continue

    return jsonify(_offline_climate_baseline(lat, lon, start_d))


def _extract_visual_image_cues(raw_bytes: bytes) -> dict[str, Any]:
    """Compute honest RGB/texture visual indicators and deterministic CV proxy chemistry estimates."""
    img = Image.open(io.BytesIO(raw_bytes)).convert("RGB").resize((224, 224))
    arr = np.asarray(img, dtype=np.float32) / 255.0
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    brightness = float(np.mean(arr))
    green_excess = float(np.mean(g - 0.5 * (r + b)))
    red_iron_tint = float(np.mean(r - b))
    texture_var = float(np.std(arr))
    darkness = 1.0 - brightness

    max_c = np.maximum(np.maximum(r, g), b)
    min_c = np.minimum(np.minimum(r, g), b)
    saturation = float(np.mean((max_c - min_c) / (max_c + 1e-4)))

    # Visual soil-surface / plant cues and deterministic optical proxy estimates
    if green_excess > 0.05:
        sample_kind = "Plant / Leaf Canopy Detected"
        vigor = "Healthy Chlorophyll" if green_excess > 0.1 else "Mild Chlorosis / Stress"
        chlorophyll_norm = max(0.0, min(1.0, (green_excess - 0.03) / 0.22))
        est_o2 = round(15.2 + 4.8 * (1.0 - max(0.0, darkness - 0.55)), 1)
        est_n = round(38.0 + 72.0 * chlorophyll_norm, 1)
        est_p = round(22.0 + 28.0 * chlorophyll_norm * (1.0 - max(0.0, red_iron_tint) * 0.4), 1)
        est_k = round(40.0 + 48.0 * (0.6 * chlorophyll_norm + 0.4 * max(0.0, 1.0 - texture_var * 2.0)), 1)
        est_ph = round(max(5.8, min(7.4, 6.2 + 0.7 * chlorophyll_norm - 0.4 * max(0.0, red_iron_tint))), 1)
    else:
        sample_kind = "Bare Soil Surface Detected"
        vigor = "Dark / Organic or Moist Surface" if brightness < 0.38 else "Light / Dry Mineral Surface"
        aeration_norm = max(0.0, min(1.0, 0.55 * (1.0 - max(0.0, darkness - 0.65) * 1.4) + 0.45 * min(1.0, texture_var * 4.5)))
        organic_norm = max(0.0, min(1.0, (darkness - 0.18) / 0.65))
        est_o2 = round(max(10.5, min(21.0, 11.5 + 9.2 * aeration_norm)), 1)
        est_n = round(max(20.0, min(98.0, 24.0 + 68.0 * organic_norm)), 1)
        est_p = round(max(16.0, min(52.0, 18.0 + 26.0 * (0.6 * organic_norm + 0.4 * (1.0 - abs(red_iron_tint))) )), 1)
        est_k = round(max(28.0, min(90.0, 32.0 + 46.0 * (0.5 * saturation + 0.5 * organic_norm))), 1)
        # Red laterite iron-oxide tint skews slightly acidic; pale/gray calcareous crust skews slightly alkaline
        est_ph = round(max(5.3, min(8.1, 6.9 - 2.4 * max(0.0, red_iron_tint) + 0.9 * max(0.0, brightness - 0.62))), 1)

    estimated_props = {
        "soil_o2_pct": est_o2,
        "nitrogen_mg_kg": est_n,
        "phosphorus_mg_kg": est_p,
        "potassium_mg_kg": est_k,
        "ph": est_ph,
    }

    return {
        "visual_sample_type": sample_kind,
        "visual_assessment": vigor,
        "surface_darkness_index": round(darkness * 100.0, 1),
        "chlorophyll_greenness_index": round(max(0.0, min(100.0, (green_excess + 0.1) * 250.0)), 1),
        "iron_oxide_redness_index": round(max(0.0, min(100.0, (red_iron_tint + 0.1) * 200.0)), 1),
        "texture_roughness": round(texture_var * 100.0, 1),
        "estimated_chemical_properties": estimated_props,
        "disclaimer": (
            "Visual estimates use RGB/texture optical proxies from your uploaded image (not a chemical laboratory test). "
            "You can edit any O₂, N, P, K, or pH field with soil-test card measurements."
        ),
    }


@crop_suitability_bp.post("/estimate-from-image")
def estimate_chemistry_from_image():
    image_file = request.files.get("image")
    if not image_file or not image_file.filename:
        return jsonify({"error": "No soil or plant image uploaded."}), 400
    try:
        visual_cues = _extract_visual_image_cues(image_file.read())
    except Exception as exc:
        return jsonify({"error": f"Invalid uploaded image: {exc}"}), 400
    return jsonify({
        "visual_analysis": visual_cues,
        "estimated_chemical_properties": visual_cues["estimated_chemical_properties"],
    })


@crop_suitability_bp.post("/analyze")
def analyze_crop_suitability():
    image_file = request.files.get("image")
    visual_cues = None
    if image_file and image_file.filename:
        try:
            visual_cues = _extract_visual_image_cues(image_file.read())
        except Exception as exc:
            return jsonify({"error": f"Invalid uploaded image: {exc}"}), 400

    # Form fields (from multipart form) or JSON
    data = request.form if request.form else (request.get_json(silent=True) or {})
    avg_temp = float(data.get("avg_temp_c") or 29.5)
    total_rain = float(data.get("total_rainfall_mm") or 45.0)
    soil_o2_pct = float(data.get("soil_o2_pct") or 0.0)
    nitrogen = float(data.get("nitrogen_mg_kg") or 0.0)
    phosphorus = float(data.get("phosphorus_mg_kg") or 0.0)
    potassium = float(data.get("potassium_mg_kg") or 0.0)
    ph_val = float(data.get("ph") or 0.0)
    has_chem_inputs = any(v > 0.0 for v in (soil_o2_pct, nitrogen, phosphorus, potassium, ph_val))
    chem_source = "USER_SOIL_TEST_CARD_INPUT"

    if not has_chem_inputs and visual_cues is not None:
        est = visual_cues["estimated_chemical_properties"]
        soil_o2_pct = est["soil_o2_pct"]
        nitrogen = est["nitrogen_mg_kg"]
        phosphorus = est["phosphorus_mg_kg"]
        potassium = est["potassium_mg_kg"]
        ph_val = est["ph"]
        has_chem_inputs = True
        chem_source = "AI_IMAGE_VISUAL_ESTIMATE"

    recommendations = []
    for entry in CROP_KNOWLEDGE_BASE:
        score = 100.0
        reasons = []
        warnings = []

        if not (entry["temp_min"] <= avg_temp <= entry["temp_max"]):
            diff = min(abs(avg_temp - entry["temp_min"]), abs(avg_temp - entry["temp_max"]))
            score -= min(30.0, diff * 4.0)
            warnings.append(f"30d avg temp {avg_temp}°C outside {entry['temp_min']}–{entry['temp_max']}°C")
        else:
            reasons.append(f"Temperature ({avg_temp}°C) fits ideal window")

        if total_rain < entry["rain_30d_min"]:
            deficit = entry["rain_30d_min"] - total_rain
            score -= min(35.0, deficit * 0.4)
            warnings.append(f"Low 30d rain ({total_rain} mm < {entry['rain_30d_min']} mm); supplemental AWH drip needed")
        elif total_rain > entry["rain_30d_max"]:
            score -= 20.0
            warnings.append("Excess rainfall risk")
        else:
            reasons.append("Historical rainfall compatible")

        if has_chem_inputs:
            if ph_val > 0.0:
                if not (entry["ph_min"] <= ph_val <= entry["ph_max"]):
                    score -= 15.0
                    warnings.append(f"Soil pH {ph_val} outside {entry['ph_min']}–{entry['ph_max']}")

            if soil_o2_pct > 0.0:
                if soil_o2_pct < entry["o2_min"]:
                    score -= 15.0
                    warnings.append(f"Soil O₂ ({soil_o2_pct}%) below optimal {entry['o2_min']}%")
                else:
                    reasons.append(f"Soil O₂ ({soil_o2_pct}%) supports root respiration")

            if nitrogen > 0.0 and nitrogen < entry["n_min"]:
                score -= 10.0
                warnings.append(f"Low Nitrogen ({nitrogen} < {entry['n_min']} mg/kg)")
            if phosphorus > 0.0 and phosphorus < entry["p_min"]:
                score -= 10.0
                warnings.append(f"Low Phosphorus ({phosphorus} < {entry['p_min']} mg/kg)")
            if potassium > 0.0 and potassium < entry["k_min"]:
                score -= 8.0
                warnings.append(f"Low Potassium ({potassium} < {entry['k_min']} mg/kg)")
        else:
            warnings.append("Chemical properties left at 0; scored by location climate & rainfall")

        recommendations.append({
            "crop": entry["crop"],
            "suitability_score": round(max(5.0, min(99.0, score)), 1),
            "water_need": entry["water_need"],
            "notes": entry["notes"],
            "reasons": reasons,
            "warnings": warnings,
        })

    recommendations.sort(key=lambda x: x["suitability_score"], reverse=True)

    return jsonify({
        "visual_analysis": visual_cues,
        "chemical_properties_used": {
            "source": chem_source if has_chem_inputs else "NOT_PROVIDED",
            "soil_o2_pct": soil_o2_pct,
            "nitrogen_mg_kg": nitrogen,
            "phosphorus_mg_kg": phosphorus,
            "potassium_mg_kg": potassium,
            "ph": ph_val,
        },
        "climate_summary": {
            "avg_temp_c": avg_temp,
            "total_rainfall_mm": total_rain,
        },
        "recommended_crops": recommendations,
    })
