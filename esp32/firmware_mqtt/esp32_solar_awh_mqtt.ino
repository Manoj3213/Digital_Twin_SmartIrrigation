/*
 * Solar-Powered Atmospheric Water Harvesting Digital Twin — ESP32 MQTT Firmware
 * Publishes telemetry to:   solar_awh/esp32/esp32-awh-01/telemetry
 * Subscribes commands on:   solar_awh/esp32/esp32-awh-01/command
 * Publishes pump ACKs to:   solar_awh/esp32/esp32-awh-01/pump_ack
 *
 * Libraries required:
 *   - PubSubClient by Nick O'Leary
 *   - DHT sensor library by Adafruit
 *   - ArduinoJson v7+
 */

#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <DHT.h>

const char* WIFI_SSID     = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
const char* MQTT_BROKER   = "192.168.1.100";
const int   MQTT_PORT     = 1883;
const char* DEVICE_ID     = "esp32-awh-01";

const char* TOPIC_TELEMETRY = "solar_awh/esp32/esp32-awh-01/telemetry";
const char* TOPIC_COMMAND   = "solar_awh/esp32/esp32-awh-01/command";
const char* TOPIC_ACK       = "solar_awh/esp32/esp32-awh-01/pump_ack";

#define DHT_PIN         4
#define SOIL_ADC_PIN    34
#define SOLAR_ADC_PIN   35
#define BATTERY_ADC_PIN 32
#define TRIG_PIN        5
#define ECHO_PIN        18
#define PUMP_RELAY_PIN  26
#define AWH_RELAY_PIN   27

WiFiClient espClient;
PubSubClient mqtt(espClient);
DHT dht(DHT_PIN, DHT22);

bool pumpState = false;
float lastTankPct = 50.0f;
unsigned long lastPublishMs = 0;

void publishAck() {
  JsonDocument doc;
  doc["device_id"] = DEVICE_ID;
  doc["pump_on"] = pumpState;
  String out;
  serializeJson(doc, out);
  mqtt.publish(TOPIC_ACK, out.c_str(), true);
}

void onMqttMessage(char* topic, byte* payload, unsigned int length) {
  JsonDocument doc;
  if (deserializeJson(doc, payload, length) != DeserializationError::Ok) return;
  bool desired = doc["pump_on"] | false;
  if (desired && lastTankPct <= 8.0f) {
    desired = false; // Local hardware dry-run protection
  }
  pumpState = desired;
  digitalWrite(PUMP_RELAY_PIN, pumpState ? HIGH : LOW);
  publishAck();
}

void ensureMqtt() {
  while (!mqtt.connected()) {
    if (mqtt.connect(DEVICE_ID)) {
      mqtt.subscribe(TOPIC_COMMAND);
    } else {
      delay(2000);
    }
  }
}

float readTankPct() {
  digitalWrite(TRIG_PIN, LOW); delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH); delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  long d = pulseIn(ECHO_PIN, HIGH, 30000);
  if (d == 0) return lastTankPct;
  float cm = (d * 0.0343f) / 2.0f;
  return constrain(((45.0f - cm) / 39.0f) * 100.0f, 0.0f, 100.0f);
}

void setup() {
  Serial.begin(115200);
  dht.begin();
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(PUMP_RELAY_PIN, OUTPUT);
  pinMode(AWH_RELAY_PIN, OUTPUT);
  digitalWrite(PUMP_RELAY_PIN, LOW);

  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) delay(400);

  mqtt.setServer(MQTT_BROKER, MQTT_PORT);
  mqtt.setCallback(onMqttMessage);
}

void loop() {
  if (!mqtt.connected()) ensureMqtt();
  mqtt.loop();

  if (millis() - lastPublishMs < 5000) return;
  lastPublishMs = millis();

  float tempC = dht.readTemperature();
  float humPct = dht.readHumidity();
  if (isnan(tempC) || isnan(humPct)) return;

  float soilPct = constrain(map(analogRead(SOIL_ADC_PIN), 3200, 1350, 0, 100), 0, 100);
  float solarW = max(0.0f, ((analogRead(SOLAR_ADC_PIN) / 4095.0f) * 3.3f * 5.54f - 2.0f) * 6.5f);
  float batV = (analogRead(BATTERY_ADC_PIN) / 4095.0f) * 3.3f * 5.54f;
  float batPct = constrain(((batV - 10.8f) / 2.0f) * 100.0f, 0.0f, 100.0f);
  lastTankPct = readTankPct();

  bool awhActive = (solarW > 20.0f || batPct > 35.0f) && lastTankPct < 98.0f;
  digitalWrite(AWH_RELAY_PIN, awhActive ? HIGH : LOW);

  JsonDocument doc;
  doc["device_id"] = DEVICE_ID;
  doc["temperature_c"] = tempC;
  doc["humidity_pct"] = humPct;
  doc["soil_moisture_pct"] = soilPct;
  doc["solar_power_w"] = solarW;
  doc["battery_level_pct"] = batPct;
  doc["tank_level_pct"] = lastTankPct;
  doc["water_tank_liters"] = (lastTankPct / 100.0f) * 50.0f;
  doc["awh_active"] = awhActive;
  doc["pump_on"] = pumpState;

  String out;
  serializeJson(doc, out);
  mqtt.publish(TOPIC_TELEMETRY, out.c_str());
}
