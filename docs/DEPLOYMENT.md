# Environment Configuration & Deployment Guide

## 1. Environment Variables

### Backend (`backend/.env`)
| Variable | Description | Default |
|---|---|---|
| `FLASK_ENV` | `development` or `production` | `development` |
| `PORT` | Flask listening port | `5000` |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins | `http://localhost:5173` |
| `DEFAULT_DATA_MODE` | `simulation` or `hardware` | `simulation` |
| `HARDWARE_TIMEOUT_SECONDS` | Seconds before ESP32 is marked offline | `35` |
| `FIREBASE_CREDENTIALS_PATH` | Path to Firebase service account JSON | *(empty = local JSON fallback)* |
| `FIREBASE_DATABASE_URL` | Firebase Realtime Database URL | *(empty)* |
| `MQTT_BROKER_HOST` | MQTT broker hostname (e.g. Mosquitto/HiveMQ) | *(empty = HTTP only)* |
| `MQTT_BROKER_PORT` | MQTT broker TCP port | `1883` |
| `ESP32_API_KEY` | Optional shared secret checked on `X-Device-Key` | *(empty)* |

### Frontend (`frontend/.env`)
| Variable | Description |
|---|---|
| `VITE_API_BASE_URL` | Blank in local dev (uses Vite proxy), or full backend URL in production (e.g. `https://your-api.onrender.com`) |

## 2. Firebase Setup
1. Create a project in [Firebase Console](https://console.firebase.google.com/).
2. Enable **Realtime Database** and note your database URL (`https://<project>-default-rtdb.firebaseio.com`).
3. Go to **Project Settings -> Service Accounts -> Generate New Private Key**, save as `backend/firebase-key.json`.
4. Set `FIREBASE_CREDENTIALS_PATH=firebase-key.json` and `FIREBASE_DATABASE_URL=...` in `backend/.env`.

## 3. Production Deployment
- **Backend (Render / Railway / VPS)**:
  - Build command: `pip install -r requirements.txt`
  - Start command: `gunicorn -w 2 -b 0.0.0.0:$PORT "app:create_app()"`
- **Frontend (Vercel / Netlify)**:
  - Build command: `npm run build`
  - Output directory: `dist`
  - Set `VITE_API_BASE_URL` to your deployed Flask API URL, and add your frontend domain to `CORS_ORIGINS` on the backend.
