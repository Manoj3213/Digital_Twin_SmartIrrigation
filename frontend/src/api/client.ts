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
  timeout: 20000,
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
