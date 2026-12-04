"""Shared soil image validation, preprocessing, and Pillow/NumPy feature extraction."""
from __future__ import annotations

import io
from pathlib import Path
from typing import Tuple

import numpy as np
from PIL import Image, UnidentifiedImageError

IMG_SIZE: Tuple[int, int] = (224, 224)
MAX_IMAGE_BYTES: int = 10 * 1024 * 1024  # 10 MB
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_PIL_FORMATS = {"JPEG", "PNG", "WEBP"}

SOIL_CLASSES = [
    "DRY SOIL",
    "MODERATELY MOIST SOIL",
    "MOIST SOIL",
    "VERY WET SOIL",
]

FOLDER_TO_CLASS = {
    "DRY_SOIL": "DRY SOIL",
    "MODERATELY_MOIST_SOIL": "MODERATELY MOIST SOIL",
    "MOIST_SOIL": "MOIST SOIL",
    "VERY_WET_SOIL": "VERY WET SOIL",
}

CLASS_TO_FOLDER = {v: k for k, v in FOLDER_TO_CLASS.items()}


class ImageValidationError(ValueError):
    """Raised when an uploaded or dataset image fails format, size, or quality checks."""


def validate_and_preprocess_bytes(raw_bytes: bytes, filename: str = "upload.jpg") -> Tuple[np.ndarray, dict]:
    """Validate uploaded image bytes and return normalized (224, 224, 3) [0, 1] float32 RGB array."""
    if not raw_bytes:
        raise ImageValidationError("No image data received.")
    if len(raw_bytes) > MAX_IMAGE_BYTES:
        raise ImageValidationError(f"Image exceeds maximum allowed size of {MAX_IMAGE_BYTES // (1024 * 1024)} MB.")

    ext = Path(filename or "").suffix.lower()
    if ext and ext not in ALLOWED_EXTENSIONS:
        raise ImageValidationError(
            f"Unsupported file format '{ext}'. Allowed formats: JPG, JPEG, PNG, WEBP."
        )

    try:
        probe = Image.open(io.BytesIO(raw_bytes))
        fmt = (probe.format or "").upper()
        probe.verify()
        if fmt not in ALLOWED_PIL_FORMATS:
            raise ImageValidationError(
                f"Unsupported image encoding '{fmt}'. Allowed encodings: JPEG, PNG, WEBP."
            )
        img = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
    except ImageValidationError:
        raise
    except (UnidentifiedImageError, OSError, Exception) as exc:
        raise ImageValidationError(f"Corrupted or unreadable image file: {exc}") from exc

    width, height = img.size
    if width < 64 or height < 64:
        raise ImageValidationError(
            f"Image resolution ({width}x{height}) is too small. Minimum required is 64x64 pixels."
        )

    resized = img.resize(IMG_SIZE, Image.Resampling.BILINEAR)
    arr_u8 = np.asarray(resized, dtype=np.float32)

    # Reject completely blank, solid-color, or lens-covered frames
    if float(np.std(arr_u8)) < 6.0:
        raise ImageValidationError(
            "Image appears blank, uniform, or lens-obstructed (insufficient texture detail for soil analysis)."
        )

    mean_brightness = float(np.mean(arr_u8))
    if mean_brightness < 8.0 or mean_brightness > 250.0:
        raise ImageValidationError(
            "Image is severely underexposed or overexposed. Please capture soil in clear lighting."
        )

    rgb01 = arr_u8 / 255.0
    meta = {
        "original_width": width,
        "original_height": height,
        "format": fmt,
        "mean_brightness": round(mean_brightness, 1),
    }
    return rgb01, meta


def extract_soil_visual_features(rgb01: np.ndarray) -> Tuple[np.ndarray, dict[str, float]]:
    """Extract 12 lightweight optical/texture features for soil moisture estimation."""
    r = rgb01[:, :, 0]
    g = rgb01[:, :, 1]
    b = rgb01[:, :, 2]

    lum = 0.299 * r + 0.587 * g + 0.114 * b
    max_c = np.maximum(np.maximum(r, g), b)
    min_c = np.minimum(np.minimum(r, g), b)
    sat = (max_c - min_c) / (max_c + 1e-4)

    dx = np.abs(lum[:, 1:] - lum[:, :-1])
    dy = np.abs(lum[1:, :] - lum[:-1, :])
    texture_energy = float(0.5 * (np.mean(dx) + np.mean(dy)))

    mean_r = float(np.mean(r))
    mean_g = float(np.mean(g))
    mean_b = float(np.mean(b))
    lum_mean = float(np.mean(lum))
    lum_std = float(np.std(lum))
    lum_p10 = float(np.percentile(lum, 10))
    lum_p90 = float(np.percentile(lum, 90))
    sat_mean = float(np.mean(sat))
    warmth = (mean_r - mean_b) / (mean_r + mean_g + mean_b + 1e-4)
    dark_fraction = float(np.mean(lum < 0.28))
    wet_gloss_fraction = float(np.mean((lum > 0.82) & (sat < 0.18)))

    feat_dict = {
        "lum_mean": round(lum_mean, 4),
        "lum_std": round(lum_std, 4),
        "lum_p10": round(lum_p10, 4),
        "lum_p90": round(lum_p90, 4),
        "mean_r": round(mean_r, 4),
        "mean_g": round(mean_g, 4),
        "mean_b": round(mean_b, 4),
        "sat_mean": round(sat_mean, 4),
        "warmth_rb": round(warmth, 4),
        "texture_energy": round(texture_energy, 4),
        "dark_fraction": round(dark_fraction, 4),
        "wet_gloss_fraction": round(wet_gloss_fraction, 4),
    }
    vec = np.array(
        [
            lum_mean,
            lum_std,
            lum_p10,
            lum_p90,
            mean_r,
            mean_g,
            mean_b,
            sat_mean,
            warmth,
            texture_energy,
            dark_fraction,
            wet_gloss_fraction,
        ],
        dtype=np.float32,
    )
    return vec, feat_dict


def load_and_preprocess_path(image_path: Path) -> np.ndarray:
    raw = Path(image_path).read_bytes()
    rgb01, _ = validate_and_preprocess_bytes(raw, filename=image_path.name)
    return rgb01
