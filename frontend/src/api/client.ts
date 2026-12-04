import axios from 'axios'
import type {
  AlertItem,
  IrrigationEvent,
  LatestSensorsResponse,
  PredictionResponse,
  SensorReading,
  SoilAnalysisRecord,
  SoilLatestResponse,
  SoilPredictResponse,
  SoilThresholds,
  SystemConfig,
} from '@/types/twin'

const baseURL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')

export const api = axios.create({
  baseURL,
  timeout: 45000,
})

export const twinApi = {
  getHealth: () => api.get('/api/health').then((r) => r.data),
  getLatestSensors: (advance = false) =>
    api.get<LatestSensorsResponse>(`/api/sensors/latest?advance=${advance}`).then((r) => r.data),
  getHistory: (limit = 60, source?: string) =>
    api
      .get<{ count: number; readings: SensorReading[] }>(
        `/api/sensors/history?limit=${limit}${source ? `&source=${source}` : ''}`,
      )
      .then((r) => r.data),
  simulateStep: () => api.post('/api/sensors/simulate/step').then((r) => r.data),
  simulateScenario: (scenario: string) =>
    api.post('/api/sensors/simulate/scenario', { scenario }).then((r) => r.data),
  setSimulatedInputs: (payload: Record<string, number | null>) =>
    api.post('/api/sensors/simulated-inputs', payload).then((r) => r.data),

  // AI Soil Image Analysis endpoints (proxied cleanly via /api/soil/*; root /predict,/latest,/history,/settings also exposed on Flask)
  predictSoilImage: (file: File) => {
    const form = new FormData()
    form.append('image', file)
    return api
      .post<SoilPredictResponse>('/api/soil/predict', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data)
  },
  getLatestSoilAnalysis: () => api.get<SoilLatestResponse>('/api/soil/latest').then((r) => r.data),
  getSoilHistory: (range: 'all' | 'daily' | 'weekly' = 'all', limit = 100) =>
    api
      .get<{ count: number; range: string; records: SoilAnalysisRecord[] }>(
        `/api/soil/history?range=${range}&limit=${limit}`,
      )
      .then((r) => r.data),
  updateSoilThresholds: (payload: Partial<SystemConfig>) =>
    api
      .post<{ status: string; config: SystemConfig; thresholds: SoilThresholds }>('/api/soil/settings', payload)
      .then((r) => r.data),

  getIrrigationStatus: () => api.get('/api/irrigation/status').then((r) => r.data),
  controlPump: (pump_on: boolean, reason?: string) =>
    api.post('/api/irrigation/control', { pump_on, reason }).then((r) => r.data),
  setIrrigationMode: (mode: 'auto' | 'manual') =>
    api.post('/api/irrigation/mode', { mode }).then((r) => r.data),
  getIrrigationHistory: (limit = 40) =>
    api.get<{ count: number; events: IrrigationEvent[] }>(`/api/irrigation/history?limit=${limit}`).then((r) => r.data),

  getPredictions: () => api.get<PredictionResponse>('/api/predictions').then((r) => r.data),
  predictCustom: (payload: Record<string, number>) =>
    api.post<PredictionResponse>('/api/predictions/custom', payload).then((r) => r.data),
  retrainModels: () => api.post('/api/predictions/retrain').then((r) => r.data),

  getAlerts: () =>
    api.get<{ alerts: AlertItem[]; unacknowledged_count: number }>('/api/alerts').then((r) => r.data),
  acknowledgeAlert: (id: string) => api.post(`/api/alerts/${id}/acknowledge`).then((r) => r.data),
  clearAcknowledgedAlerts: () => api.post('/api/alerts/clear').then((r) => r.data),

  getSettings: () =>
    api.get<{
      config: SystemConfig
      integrations: { firebase_connected: boolean; mqtt_connected: boolean; http_ingestion_endpoint: string }
    }>('/api/settings').then((r) => r.data),
  updateSettings: (updates: Partial<SystemConfig>) =>
    api.put<{ config: SystemConfig }>('/api/settings', updates).then((r) => r.data),

  getAnalyticsSummary: (limit = 100) => api.get(`/api/analytics/summary?limit=${limit}`).then((r) => r.data),
  exportCsvUrl: `${baseURL}/api/analytics/export?format=csv`,
}

/** Browser-direct Open-Meteo weather fetch used as fallback if shared cloud IP is rate-limited (HTTP 429). */
export async function fetchOpenMeteoDirect(lat: number, lon: number) {
  const endD = new Date(Date.now() - 2 * 86400_000)
  const startD = new Date(endD.getTime() - 29 * 86400_000)
  const fmt = (d: Date) => d.toISOString().slice(0, 10)

  const [curRes, histRes] = await Promise.all([
    axios.get('https://api.open-meteo.com/v1/forecast', {
      params: {
        latitude: lat,
        longitude: lon,
        current: 'temperature_2m,relative_humidity_2m,rain,soil_moisture_0_to_1cm',
        timezone: 'auto',
      },
      timeout: 8000,
    }),
    axios.get('https://archive-api.open-meteo.com/v1/archive', {
      params: {
        latitude: lat,
        longitude: lon,
        start_date: fmt(startD),
        end_date: fmt(endD),
        daily: 'temperature_2m_mean,relative_humidity_2m_mean,precipitation_sum',
        timezone: 'auto',
      },
      timeout: 10000,
    }),
  ])

  const cur = curRes.data?.current || {}
  const daily = histRes.data?.daily || {}
  const temps: number[] = (daily.temperature_2m_mean || []).filter((v: any) => v != null)
  const hums: number[] = (daily.relative_humidity_2m_mean || []).filter((v: any) => v != null)
  const rains: number[] = (daily.precipitation_sum || []).filter((v: any) => v != null)

  return {
    source: 'OPEN_METEO_BROWSER_DIRECT',
    latitude: Number(lat.toFixed(4)),
    longitude: Number(lon.toFixed(4)),
    current: {
      temperature_c: cur.temperature_2m,
      humidity_pct: cur.relative_humidity_2m,
      rain_mm: cur.rain,
      satellite_surface_soil_moisture_m3m3: cur.soil_moisture_0_to_1cm ?? null,
    },
    historical_30d: {
      dates: daily.time || [],
      temp_mean_c: daily.temperature_2m_mean || [],
      humidity_mean_pct: daily.relative_humidity_2m_mean || [],
      precipitation_mm: daily.precipitation_sum || [],
      avg_temp_c: temps.length ? Number((temps.reduce((a, b) => a + b, 0) / temps.length).toFixed(1)) : 29.0,
      avg_humidity_pct: hums.length ? Number((hums.reduce((a, b) => a + b, 0) / hums.length).toFixed(1)) : 60.0,
      total_rainfall_mm: rains.length ? Number(rains.reduce((a, b) => a + b, 0).toFixed(1)) : 0.0,
    },
  }
}
