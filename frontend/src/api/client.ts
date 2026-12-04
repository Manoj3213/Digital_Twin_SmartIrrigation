import axios from 'axios'
import type {
  AlertItem,
  IrrigationEvent,
  LatestSensorsResponse,
  PredictionResponse,
  SensorReading,
  SystemConfig,
} from '@/types/twin'

const baseURL = import.meta.env.VITE_API_BASE_URL || ''

export const api = axios.create({
  baseURL,
  timeout: 10000,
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
