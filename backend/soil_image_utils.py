"""Shared soil image validation & 224x224 preprocessing for training and inference."""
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


def preprocess_array_for_mobilenetv2(rgb_array: np.ndarray) -> np.ndarray:
    """Scale uint8 [0, 255] RGB array to [-1, 1] matching MobileNetV2 preprocessing."""
    arr = rgb_array.astype(np.float32)
    return (arr / 127.5) - 1.0


def validate_and_preprocess_bytes(raw_bytes: bytes, filename: str = "upload.jpg") -> Tuple[np.ndarray, dict]:
    """Validate uploaded image bytes and return preprocessed (224, 224, 3) float32 tensor."""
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
    arr = np.asarray(resized, dtype=np.float32)

    # Reject completely blank, solid-color, or lens-covered frames
    if float(np.std(arr)) < 6.0:
        raise ImageValidationError(
            "Image appears blank, uniform, or lens-obstructed (insufficient texture detail for soil analysis)."
        )

    mean_brightness = float(np.mean(arr))
    if mean_brightness < 8.0 or mean_brightness > 250.0:
        raise ImageValidationError(
            "Image is severely underexposed or overexposed. Please capture soil in clear lighting."
        )

    preprocessed = preprocess_array_for_mobilenetv2(arr)
    meta = {"original_width": width, "original_height": height, "format": fmt, "mean_brightness": round(mean_brightness, 1)}
    return preprocessed, meta


def load_and_preprocess_path(image_path: Path) -> np.ndarray:
    raw = Path(image_path).read_bytes()
    tensor, _ = validate_and_preprocess_bytes(raw, filename=image_path.name)
    return tensor
