# AI-Based Smart Irrigation Digital Twin Using Image-Based Soil Moisture Estimation

A software-only, AI-powered Smart Irrigation & Solar Atmospheric Water Harvesting Digital Twin built with **React**, **Tailwind CSS**, **Chart.js**, **Three.js**, **Python Flask**, **TensorFlow/Keras (MobileNetV2)**, **Scikit-learn**, and **SQLite (`database/irrigation.db`)**.

---

## Key Upgrades & Features
1. **No Random Soil Moisture Values:** Random soil moisture generation has been completely removed. Soil moisture comes strictly from AI image analysis (or future hardware sensors).
2. **AI-Based Soil Moisture Detection (`Dashboard` + `AI Soil Analysis` page):**
   - **Upload Soil Image** (`JPG`, `JPEG`, `PNG`, `WEBP`, up to 10 MB) with preview & removal.
   - **Live Camera Capture** (mobile rear camera & desktop webcam) with capture/retake/flip controls.
   - **TensorFlow/Keras MobileNetV2** 224×224 pipeline classifying `DRY SOIL`, `MODERATELY MOIST SOIL`, `MOIST SOIL`, and `VERY WET SOIL` (plus a separate calibrated regression model when paired reference moisture % labels are supplied).
3. **Intelligent Crop- & Soil-Specific Irrigation Decisions:** Configurable thresholds per crop (`Maize / Sweetcorn`, `Millets`, `Rice / Paddy`, `Tomato / Vegetables`, `Wheat`) and soil type (`Sandy Loam`, `Red Loam`, `Clay Loam`, `Black Cotton`) represented as software simulation.
4. **SQLite Persistence (`database/irrigation.db`):** Stores `soil_analysis` records (`id`, `image_filename`, `analysis_timestamp`, `predicted_condition`, `moisture_percentage`, `classification_confidence`, `irrigation_status`, `model_version`) with Daily/Weekly Chart.js history.
5. **Simulated Non-Soil Parameters:** Humidity, temperature, solar power, battery level, and harvested water are deterministic simulated values (with manual entry controls) clearly separated from AI-derived soil moisture.
6. **3D Digital Twin Synchronization:** Three.js soil bed, crops, moisture probes, and HUD dynamically update from the latest AI soil image analysis.

---

## Project Structure

```text
DigitalTwin/
├── backend/
│   ├── app.py                   # Flask entry point
│   ├── run.py                   # Alternate Flask entry point
│   ├── train_model.py           # MobileNetV2 classifier + optional calibrated regressor trainer
│   ├── evaluate_model.py        # Accuracy, Precision, Recall, F1, MAE, RMSE evaluator
│   ├── predict.py               # Image validation, 224x224 preprocessing, and inference
│   ├── soil_image_utils.py      # Shared validation & MobileNetV2 preprocessing
│   ├── requirements.txt
│   ├── app/                     # Flask blueprints, SQLite, Firebase fallback, AI predictor, simulation
│   └── tests/                   # API, safety interlock, and AI soil pipeline tests
├── frontend/                    # React + Vite + Tailwind + Chart.js + Three.js UI
├── dataset/                     # Labelled soil image dataset folders + moisture_labels.csv + README.md
├── database/                    # SQLite irrigation.db (created automatically at runtime)
├── esp32/                       # Optional future ESP32 HTTP & MQTT firmware
└── docs/
```

---

## Training the AI Soil Model (Required Before Live Image Classification)
Because no genuine agricultural soil image dataset is bundled in this repository, `backend/soil_model.keras` is not pre-fabricated with fake weights. To train the real model:
1. Follow [dataset/README.md](file:///c:/Users/Manoj%20Reddy/Downloads/DigitalTwin/dataset/README.md) to add genuine soil photographs into `dataset/train|validation|test/` (and optionally `dataset/moisture_labels.csv` for calibrated moisture % estimation).
2. Run:
   ```bash
   cd backend
   venv\Scripts\activate
   python train_model.py
   python evaluate_model.py
   ```
   This saves `backend/soil_model.keras` (and `backend/soil_regression_model.keras` when paired % labels are provided).

---

## Local Installation & Running

### 1. Backend
```bash
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
python app.py
```

### 2. Frontend
```bash
cd frontend
npm install
copy .env.example .env
npm run dev
```
Open `http://localhost:5173`.
