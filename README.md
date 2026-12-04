# Solar-Powered Atmospheric Water Harvesting Digital Twin for Smart Irrigation

A full-stack cyber-physical Digital Twin platform for off-grid semi-arid agriculture combining **solar PV energy**, **Peltier atmospheric water harvesting (AWH)**, **ESP32 IoT telemetry (HTTP & MQTT)**, **Firebase Realtime Database**, **Python Flask**, **Scikit-learn AI forecasting**, **Chart.js analytics**, and an interactive **Three.js 3D Digital Twin** (plus animated prototype video toggle).

---

## Project Folder Structure

```text
DigitalTwin/
├── backend/
│   ├── app/
│   │   ├── ai/                    # Scikit-learn RandomForest & GradientBoosting models
│   │   ├── routes/                # Flask REST blueprints (sensors, irrigation, predictions, alerts, analytics, settings)
│   │   ├── services/              # Firebase DB + fallback store, MQTT client, Simulation mode, Irrigation safety, Alerts
│   │   ├── config.py
│   │   └── __init__.py
│   ├── tests/                     # Flask API & safety interlock unit tests
│   ├── .env.example
│   ├── requirements.txt
│   └── run.py
├── frontend/
│   ├── public/
│   │   ├── textures/              # Reusable solar & soil textures
│   │   └── videos/prototype-animation.mp4
│   ├── src/
│   │   ├── api/                   # Axios REST client
│   │   ├── components/            # Sidebar, Header, MetricCard, Chart.js config, Three.js 3D scene
│   │   ├── context/               # TwinContext polling & state sync
│   │   ├── pages/                 # 8 pages: Home, Dashboard, DigitalTwin, Analytics, Predictions, IrrigationControl, Alerts, Settings
│   │   └── types/
│   ├── .env.example
│   ├── package.json
│   └── vite.config.ts
├── esp32/
│   ├── firmware_http/             # ESP32 Arduino sketch (HTTP REST + relay ACK)
│   ├── firmware_mqtt/             # ESP32 Arduino sketch (MQTT + relay ACK)
│   └── README.md                  # Sensor wiring & calibration guide
└── docs/
    ├── WORKFLOW_AND_IDEA.md       # Project concept, architecture & workflow
    └── DEPLOYMENT.md              # Environment variables & cloud deployment guide
```

---

## Quick Start (Local Installation)

### 1. Backend (Python Flask + Scikit-learn)
```bash
cd backend
python -m venv venv
# Windows:
venv\Scripts\activate
# macOS/Linux:
# source venv/bin/activate

pip install -r requirements.txt
copy .env.example .env
python run.py
```
The Flask API starts on `http://localhost:5000`. On first run, `app/ai/train_models.py` automatically trains and saves the Scikit-learn `.joblib` models in `backend/app/ai/models/`.

### 2. Frontend (React + Vite + Tailwind + Three.js + Chart.js)
```bash
cd frontend
npm install
copy .env.example .env
npm run dev
```
Open `http://localhost:5173`. Vite proxies `/api/*` requests to `http://localhost:5000`.

### 3. Simulation Mode vs Hardware Mode
- **Simulation Mode (Default)**: Clearly labelled `SIMULATION MODE` in the header and banner. Generates physics-inspired diurnal solar, humidity, Peltier condensation, tank level, and soil moisture curves for testing scenarios (`Normal`, `High Humidity`, `Arid Heat`, `Dry Soil`, `Low Tank`, `Low Battery`).
- **Hardware Mode**: Switch **Data Source Mode** to `Hardware Mode` in **Settings** (or `DEFAULT_DATA_MODE=hardware` in `backend/.env`). The dashboard will **never** fabricate fake hardware readings — it waits for real ESP32 telemetry via `POST /api/sensors/ingest` or MQTT and marks the device offline if telemetry stops arriving.

### 4. Swapping the Animated Video
Replace `frontend/public/videos/prototype-animation.mp4` with any MP4/WebM file, or use the **Load Custom Video** button on the **Digital Twin 3D** page to preview a new animation immediately alongside or instead of the live Three.js model.
