# ESP32 Hardware Integration Guide

## Pinout Mapping

| Component | ESP32 Pin | Notes |
|---|---|---|
| DHT22 (Temp & Humidity) | GPIO 4 | 10k pull-up resistor between DATA and 3.3V |
| Capacitive Soil Moisture | GPIO 34 (ADC1) | Calibrate `SOIL_AIR_ADC` and `SOIL_WATER_ADC` |
| Solar Panel Voltage Monitor | GPIO 35 (ADC1) | Voltage divider scaling max PV voltage < 3.3V |
| Battery Voltage Monitor | GPIO 32 (ADC1) | Voltage divider scaling max 14.4V < 3.3V |
| HC-SR04 Ultrasonic (Tank) | TRIG GPIO 5 / ECHO GPIO 18 | Use 5V->3.3V resistor divider on ECHO |
| Flow / Harvest Pulse Sensor | GPIO 19 | Interrupt-driven pulse counter |
| Irrigation Pump Relay | GPIO 26 | 5V relay module driving DC 12V water pump |
| Peltier AWH Relay | GPIO 27 | Controls solar-powered Peltier condenser + fan |

## Testing Without Hardware
Keep `data_mode = "simulation"` in Settings (or `DEFAULT_DATA_MODE=simulation` in `backend/.env`).
To switch to real hardware:
1. Flash either `firmware_http/esp32_solar_awh_http.ino` or `firmware_mqtt/esp32_solar_awh_mqtt.ino`.
2. Switch **Data Source Mode** to **Hardware (ESP32)** in the Settings page.
3. The dashboard will display real ESP32 telemetry only (never fabricating fake readings if the ESP32 goes offline).
