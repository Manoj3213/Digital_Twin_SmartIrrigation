/*
 * Solar-Powered Atmospheric Water Harvesting Digital Twin — ESP32 HTTP Firmware
 * Sensors:
 *   - DHT22 (Air Temperature & Humidity) -> GPIO 4
 *   - Capacitive Soil Moisture Sensor    -> GPIO 34 (ADC1)
 *   - Solar Panel Voltage / Power (ADC)  -> GPIO 35 (ADC1 via voltage divider)
 *   - Battery Voltage / SoC (ADC)        -> GPIO 32 (ADC1 via voltage divider)
 *   - HC-SR04 Ultrasonic Tank Level      -> TRIG GPIO 5, ECHO GPIO 18
 *   - YF-S201 Flow / Harvest Pulse       -> GPIO 19 (Interrupt)
 * Actuators:
 *   - Irrigation Pump Relay (Active HIGH)-> GPIO 26
 *   - Peltier AWH Relay (Active HIGH)    -> GPIO 27
 *
 * Libraries required (Arduino Library Manager):
 *   - DHT sensor library by Adafruit
 *   - ArduinoJson by Benoit Blanchon (v7+)
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <DHT.h>

// ── Wi-Fi & Backend Configuration ───────────────────────────────────────
const char* WIFI_SSID     = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
const char* BACKEND_URL   = "http://192.168.1.100:5000/api/sensors/ingest";
const char* ACK_URL       = "http://192.168.1.100:5000/api/irrigation/ack";
const char* DEVICE_ID     = "esp32-awh-01";
const char* DEVICE_KEY    = ""; // Optional: match ESP32_API_KEY in backend/.env

// ── Pin Definitions ─────────────────────────────────────────────────────
#define DHT_PIN         4
#define DHT_TYPE        DHT22
#define SOIL_ADC_PIN    34
#define SOLAR_ADC_PIN   35
#define BATTERY_ADC_PIN 32
#define TRIG_PIN        5
#define ECHO_PIN        18
#define FLOW_PIN        19
#define PUMP_RELAY_PIN  26
#define AWH_RELAY_PIN   27

// ── Calibration Constants ───────────────────────────────────────────────
const int   SOIL_AIR_ADC       = 3200; // Dry air calibration reading
const int   SOIL_WATER_ADC     = 1350; // Submerged wet calibration reading
const float TANK_HEIGHT_CM     = 45.0; // Empty distance from sensor to tank bottom
const float TANK_FULL_CM       = 6.0;  // Distance when tank is 100% full
const float TANK_CAPACITY_L    = 50.0;
const float VOLTAGE_DIV_RATIO  = 5.54; // e.g., 100k / 22k divider
const float SOLAR_CURRENT_EST  = 6.5;  // Nominal panel current factor or replace with INA219

DHT dht(DHT_PIN, DHT_TYPE);
volatile unsigned long flowPulseCount = 0;
float waterCollectedLiters = 0.0;
bool pumpState = false;
unsigned long lastSendMs = 0;
const unsigned long SEND_INTERVAL_MS = 5000;

void IRAM_ATTR onFlowPulse() {
  flowPulseCount++;
}

float readSoilMoisturePct() {
  int raw = analogRead(SOIL_ADC_PIN);
  float pct = map(raw, SOIL_AIR_ADC, SOIL_WATER_ADC, 0, 100);
  return constrain(pct, 0.0f, 100.0f);
}

float readAdcVoltage(int pin) {
  int raw = analogRead(pin);
  return (raw / 4095.0f) * 3.3f * VOLTAGE_DIV_RATIO;
}

float readTankLevelPct() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  long duration = pulseIn(ECHO_PIN, HIGH, 30000);
  if (duration == 0) return 0.0f;
  float distCm = (duration * 0.0343f) / 2.0f;
  float fillPct = ((TANK_HEIGHT_CM - distCm) / (TANK_HEIGHT_CM - TANK_FULL_CM)) * 100.0f;
  return constrain(fillPct, 0.0f, 100.0f);
}

void sendPumpAck(bool confirmedOn) {
  if (WiFi.status() != WL_CONNECTED) return;
  HTTPClient http;
  http.begin(ACK_URL);
  http.addHeader("Content-Type", "application/json");
  JsonDocument doc;
  doc["device_id"] = DEVICE_ID;
  doc["pump_on"] = confirmedOn;
  String body;
  serializeJson(doc, body);
  http.POST(body);
  http.end();
}

void setup() {
  Serial.begin(115200);
  dht.begin();

  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(PUMP_RELAY_PIN, OUTPUT);
  pinMode(AWH_RELAY_PIN, OUTPUT);
  digitalWrite(PUMP_RELAY_PIN, LOW);
  digitalWrite(AWH_RELAY_PIN, LOW);

  pinMode(FLOW_PIN, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(FLOW_PIN), onFlowPulse, FALLING);

  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting to Wi-Fi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nConnected! IP: " + WiFi.localIP().toString());
}

void loop() {
  if (millis() - lastSendMs < SEND_INTERVAL_MS) return;
  lastSendMs = millis();

  float tempC = dht.readTemperature();
  float humPct = dht.readHumidity();
  if (isnan(tempC) || isnan(humPct)) {
    Serial.println("DHT22 read failed; skipping cycle.");
    return;
  }

  float soilPct = readSoilMoisturePct();
  float solarV = readAdcVoltage(SOLAR_ADC_PIN);
  float solarW = max(0.0f, (solarV - 2.0f) * SOLAR_CURRENT_EST);
  float batV = readAdcVoltage(BATTERY_ADC_PIN);
  float batPct = constrain(((batV - 10.8f) / (12.8f - 10.8f)) * 100.0f, 0.0f, 100.0f);
  float tankPct = readTankLevelPct();
  float tankLiters = (tankPct / 100.0f) * TANK_CAPACITY_L;

  // YF-S201 ~450 pulses per liter
  noInterrupts();
  unsigned long pulses = flowPulseCount;
  flowPulseCount = 0;
  interrupts();
  float deltaL = pulses / 450.0f;
  waterCollectedLiters += deltaL;
  float awhRateLph = deltaL * (3600000.0f / SEND_INTERVAL_MS);

  bool awhActive = (solarW > 20.0f || batPct > 35.0f) && tankPct < 98.0f;
  digitalWrite(AWH_RELAY_PIN, awhActive ? HIGH : LOW);

  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(BACKEND_URL);
    http.addHeader("Content-Type", "application/json");
    if (strlen(DEVICE_KEY) > 0) {
      http.addHeader("X-Device-Key", DEVICE_KEY);
    }

    JsonDocument doc;
    doc["device_id"] = DEVICE_ID;
    doc["temperature_c"] = tempC;
    doc["humidity_pct"] = humPct;
    doc["soil_moisture_pct"] = soilPct;
    doc["solar_power_w"] = solarW;
    doc["battery_level_pct"] = batPct;
    doc["water_collected_liters"] = waterCollectedLiters;
    doc["water_tank_liters"] = tankLiters;
    doc["tank_level_pct"] = tankPct;
    doc["awh_rate_lph"] = awhRateLph;
    doc["awh_active"] = awhActive;
    doc["pump_on"] = pumpState;

    String payload;
    serializeJson(doc, payload);
    int code = http.POST(payload);
    if (code == 200) {
      String resp = http.getString();
      JsonDocument rdoc;
      if (deserializeJson(rdoc, resp) == DeserializationError::Ok) {
        bool desiredPump = rdoc["command"]["pump_on"] | false;
        // Hardware safety check before activating relay
        if (desiredPump && tankPct <= 8.0f) {
          desiredPump = false;
        }
        if (desiredPump != pumpState) {
          pumpState = desiredPump;
          digitalWrite(PUMP_RELAY_PIN, pumpState ? HIGH : LOW);
          sendPumpAck(pumpState);
        }
      }
    } else {
      Serial.printf("HTTP ingest failed: %d\n", code);
    }
    http.end();
  }
}
