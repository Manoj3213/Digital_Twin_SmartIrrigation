# Project Idea & System Workflow

## Core Idea
Semi-arid and rain-fed smallholder farms face acute water scarcity and unreliable grid electricity. This system harvests moisture directly from ambient air using **solar-powered Peltier cooling**, stores the condensed water in an instrumented tank, monitors field conditions via an **ESP32 IoT node**, and runs **Scikit-learn AI forecasting** and **safe automated drip irrigation** synchronized with an interactive **3D Digital Twin**.

## End-to-End Workflow
1. **Solar Harvesting**: A 150W PV panel charges a LiFePO4 battery bank and powers the Peltier Atmospheric Water Generator (AWH) and ESP32 controller.
2. **Atmospheric Condensation**: When solar/battery power is available and ambient humidity permits cooling below the dew point, moisture condenses on the Peltier fins and drains into the storage tank.
3. **IoT Telemetry (ESP32 -> Flask & Firebase)**:
   - DHT22 reads air temperature (°C) and relative humidity (%).
   - Capacitive soil probe reads root-zone soil moisture (%).
   - Voltage dividers / INA219 monitor solar wattage (W) and battery level (%).
   - HC-SR04 ultrasonic sensor measures tank fill level (L & %).
   - Flow pulse sensor tracks cumulative harvested litres.
   - Readings are sent over Wi-Fi (HTTP POST `/api/sensors/ingest` or MQTT `solar_awh/esp32/{id}/telemetry`) and persisted to Firebase Realtime Database (with local JSON fallback when Firebase env vars are unset).
4. **AI Prediction (Scikit-learn)**:
   - `RandomForestRegressor` predicts hourly and 24-hour atmospheric water yield (L).
   - `GradientBoostingRegressor` forecasts 6h–24h soil moisture trajectories with and without irrigation.
   - Recommends optimal low-evaporation irrigation windows, pump duration, and solar autonomy budget.
5. **3D Digital Twin (Three.js)**:
   - Synchronizes solar panel, battery SoC bar, ESP32 heartbeat LED, Peltier fan & condensation droplets, dynamic water tank level, spinning pump impeller, drip pipe water particles, soil color, and crop health in real time.
6. **Safe Automatic Irrigation**:
   - In `AUTO` mode, pump starts only when `soil_moisture_pct < soil_moisture_min` **AND** `tank_level_pct >= low_water_threshold` **AND** `battery_level_pct >= 20%`.
   - Stops automatically at `soil_moisture_target`, or triggers a safety cutoff if water/battery reserves drop critically low, awaiting ESP32 relay confirmation (`/api/irrigation/ack` or MQTT `pump_ack`).
