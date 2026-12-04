export interface SensorReading {
  timestamp: string
  device_id: string
  data_source: 'SIMULATION' | 'HARDWARE_ESP32' | string
  is_hardware_data: boolean
  temperature_c: number
  humidity_pct: number
  dew_point_c: number
  soil_moisture_pct: number
  solar_power_w: number
  battery_level_pct: number
  water_collected_liters: number
  water_tank_liters: number
  tank_capacity_liters: number
  tank_level_pct: number
  awh_rate_lph: number
  awh_active: boolean
  condenser_temp_c: number
  pump_on: boolean
  irrigation_mode: 'auto' | 'manual'
  scenario?: string
}

export interface PumpStatus {
  is_on: boolean
  requested_state: boolean
  confirmed_hardware_state: boolean
  hardware_ack_pending?: boolean
  mode: 'auto' | 'manual'
  data_mode: 'simulation' | 'hardware'
  water_available: boolean
  battery_ok: boolean
  tank_level_pct: number
  battery_level_pct: number
  soil_moisture_pct: number | null
  soil_moisture_min: number
  soil_moisture_target: number
  last_changed_at?: string
  last_reason?: string
  blocked_reason?: string | null
  flow_rate_lpm: number
}

export interface LatestSensorsResponse {
  data_mode: 'simulation' | 'hardware'
  hardware_online: boolean
  seconds_since_last_reading: number | null
  reading: SensorReading | null
  pump: PumpStatus
  message?: string | null
}

export interface AlertItem {
  id: string
  alert_type: string
  severity: 'critical' | 'warning' | 'info'
  title: string
  message: string
  metric_value?: number | null
  acknowledged: boolean
  created_at: string
  updated_at?: string
}

export interface IrrigationEvent {
  id: string
  timestamp: string
  action: string
  mode: string
  pump_on: boolean
  soil_moisture_pct?: number | null
  tank_level_pct?: number | null
  reason: string
  confirmed?: boolean
  data_source?: string
}

export interface PredictionResponse {
  generated_at: string
  data_source: string
  current_awh_rate_lph: number
  predicted_24h_water_liters: number
  predicted_6h_soil_moisture_pct: number
  predicted_24h_soil_moisture_pct: number
  irrigation_requirement_liters: number
  recommended_pump_minutes: number
  urgency: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL'
  recommended_schedule_window: string
  tank_covers_requirement: boolean
  solar_forecast_24h_wh: number
  battery_autonomy_hours: number
  horizon: {
    labels: string[]
    awh_rate_lph: number[]
    solar_power_w: number[]
    soil_without_irrigation_pct: number[]
    soil_with_irrigation_pct: number[]
  }
  explanations: string[]
  model_metrics: Record<string, { algorithm: string; r2: number; mae_lph?: number; mae_pct?: number }>
}

export interface SystemConfig {
  data_mode: 'simulation' | 'hardware'
  irrigation_mode: 'auto' | 'manual'
  soil_moisture_min: number
  soil_moisture_target: number
  low_water_threshold: number
  critical_water_threshold: number
  low_battery_threshold: number
  tank_capacity_liters: number
  solar_rated_watts: number
  pump_flow_rate_lpm: number
  polling_interval_sec: number
  hardware_timeout_sec: number
  awh_enabled: boolean
  esp32_device_id: string
  crop_type: string
  location_name: string
}
