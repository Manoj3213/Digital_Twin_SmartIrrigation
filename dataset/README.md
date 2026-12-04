# Agricultural Soil Moisture Dataset Preparation Guide

To train the TensorFlow/Keras MobileNetV2 classifier (`backend/soil_model.keras`) and optional moisture-percentage regressor (`backend/soil_regression_model.keras`), supply **genuine agricultural soil images** organized in one of two ways:

## Option 1: Directory Structure (Classification)
Place real soil photographs (`.jpg`, `.jpeg`, `.png`, `.webp`) into the 4 category folders under `train/`, `validation/`, and `test/`:

```text
dataset/
├── train/
│   ├── DRY_SOIL/
│   ├── MODERATELY_MOIST_SOIL/
│   ├── MOIST_SOIL/
│   └── VERY_WET_SOIL/
├── validation/
│   ├── DRY_SOIL/
│   ├── MODERATELY_MOIST_SOIL/
│   ├── MOIST_SOIL/
│   └── VERY_WET_SOIL/
└── test/
    ├── DRY_SOIL/
    ├── MODERATELY_MOIST_SOIL/
    ├── MOIST_SOIL/
    └── VERY_WET_SOIL/
```

## Option 2: Paired Label CSV (Classification + Calibrated Regression %)
Populate `dataset/moisture_labels.csv` with:
- `image_path`: relative path under `dataset/` (e.g., `all_images/s01_a.jpg` or `train/DRY_SOIL/s01_a.jpg`)
- `sample_id`: physical soil sample ID (used by `GroupShuffleSplit` so photos from the **same soil sample** are NEVER placed in both training and testing sets!)
- `soil_type`: e.g., `Sandy Loam`, `Red Loamy`, `Clay Loam`, `Black Cotton`
- `condition_label`: one of `DRY SOIL`, `MODERATELY MOIST SOIL`, `MOIST SOIL`, `VERY WET SOIL`
- `moisture_percentage`: measured reference moisture % (e.g., oven-dried gravimetric or calibrated tensiometer/TDR reference)

## Collection Best Practices
1. Capture diverse soil types (sandy, loamy, clay, red soil, black soil).
2. Capture multiple lighting conditions (morning sun, midday, overcast, shade) and camera angles.
3. Keep at least 30–50+ distinct physical soil samples per category for reliable generalization.
4. Run training & evaluation from `backend/`:
   ```bash
   python train_model.py
   python evaluate_model.py
   ```
