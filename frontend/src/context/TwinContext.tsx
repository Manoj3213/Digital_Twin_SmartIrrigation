import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { twinApi } from '@/api/client'
import type {
  AlertItem,
  LatestSensorsResponse,
  PumpStatus,
  SensorReading,
  SoilAnalysisRecord,
  SoilLatestResponse,
  SystemConfig,
} from '@/types/twin'

interface TwinContextValue {
  latest: LatestSensorsResponse | null
  reading: SensorReading | null
  pump: PumpStatus | null
  history: SensorReading[]
  alerts: AlertItem[]
  unackAlerts: number
  config: SystemConfig | null
  soilLatest: SoilLatestResponse | null
  soilHistory: SoilAnalysisRecord[]
  soilHistoryRange: 'all' | 'daily' | 'weekly'
  setSoilHistoryRange: (range: 'all' | 'daily' | 'weekly') => void
  integrations: { firebase_connected: boolean; mqtt_connected: boolean; http_ingestion_endpoint: string } | null
  backendOnline: boolean
  errorMsg: string | null
  refreshAll: (advanceSim?: boolean) => Promise<void>
  applyScenario: (scenario: string) => Promise<void>
  updateSimulatedInputs: (payload: Record<string, number | null>) => Promise<void>
  updateSoilThresholds: (payload: Partial<SystemConfig>) => Promise<void>
  togglePump: (desiredOn: boolean, reason?: string) => Promise<{ ok: boolean; error?: string }>
  switchIrrigationMode: (mode: 'auto' | 'manual') => Promise<void>
  saveSettings: (updates: Partial<SystemConfig>) => Promise<void>
  ackAlert: (id: string) => Promise<void>
}

const TwinContext = createContext<TwinContextValue | undefined>(undefined)

export const TwinProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [latest, setLatest] = useState<LatestSensorsResponse | null>(null)
  const [history, setHistory] = useState<SensorReading[]>([])
  const [alerts, setAlerts] = useState<AlertItem[]>([])
  const [unackAlerts, setUnackAlerts] = useState(0)
  const [config, setConfig] = useState<SystemConfig | null>(null)
  const [soilLatest, setSoilLatest] = useState<SoilLatestResponse | null>(null)
  const [soilHistory, setSoilHistory] = useState<SoilAnalysisRecord[]>([])
  const [soilHistoryRange, setSoilHistoryRange] = useState<'all' | 'daily' | 'weekly'>('all')
  const [integrations, setIntegrations] = useState<{
    firebase_connected: boolean
    mqtt_connected: boolean
    http_ingestion_endpoint: string
  } | null>(null)
  const [backendOnline, setBackendOnline] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const refreshAll = useCallback(async (advanceSim = false) => {
    try {
      const [latestRes, histRes, alertsRes, settingsRes, soilLatestRes, soilHistRes] = await Promise.all([
        twinApi.getLatestSensors(advanceSim),
        twinApi.getHistory(48),
        twinApi.getAlerts(),
        twinApi.getSettings(),
        twinApi.getLatestSoilAnalysis(),
        twinApi.getSoilHistory(soilHistoryRange, 100),
      ])
      setLatest(latestRes)
      setHistory(histRes.readings)
      setAlerts(alertsRes.alerts)
      setUnackAlerts(alertsRes.unacknowledged_count)
      setConfig(settingsRes.config)
      setIntegrations(settingsRes.integrations)
      setSoilLatest(soilLatestRes)
      setSoilHistory(soilHistRes.records)
      setBackendOnline(true)
      setErrorMsg(null)
    } catch {
      setBackendOnline(false)
      setErrorMsg('Flask backend API is unreachable on port 5000. Start backend/app.py (or run.py) to stream data.')
    }
  }, [soilHistoryRange])

  useEffect(() => {
    refreshAll(false)
  }, [refreshAll])

  useEffect(() => {
    const intervalMs = Math.max(2500, (config?.polling_interval_sec ?? 4) * 1000)
    const id = setInterval(() => {
      const advance = config?.data_mode !== 'hardware'
      refreshAll(advance)
    }, intervalMs)
    return () => clearInterval(id)
  }, [config?.polling_interval_sec, config?.data_mode, refreshAll])

  const applyScenario = async (scenario: string) => {
    await twinApi.simulateScenario(scenario)
    await refreshAll(false)
  }

  const updateSimulatedInputs = async (payload: Record<string, number | null>) => {
    await twinApi.setSimulatedInputs(payload)
    await refreshAll(false)
  }

  const updateSoilThresholds = async (payload: Partial<SystemConfig>) => {
    await twinApi.updateSoilThresholds(payload)
    await refreshAll(false)
  }

  const togglePump = async (desiredOn: boolean, reason?: string) => {
    try {
      const res = await twinApi.controlPump(desiredOn, reason)
      await refreshAll(false)
      return { ok: Boolean(res.ok), error: res.error }
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'Pump control request blocked by safety interlock.'
      await refreshAll(false)
      return { ok: false, error: msg }
    }
  }

  const switchIrrigationMode = async (mode: 'auto' | 'manual') => {
    await twinApi.setIrrigationMode(mode)
    await refreshAll(false)
  }

  const saveSettings = async (updates: Partial<SystemConfig>) => {
    const res = await twinApi.updateSettings(updates)
    setConfig(res.config)
    await refreshAll(false)
  }

  const ackAlert = async (id: string) => {
    await twinApi.acknowledgeAlert(id)
    await refreshAll(false)
  }

  return (
    <TwinContext.Provider
      value={{
        latest,
        reading: latest?.reading ?? null,
        pump: latest?.pump ?? null,
        history,
        alerts,
        unackAlerts,
        config,
        soilLatest,
        soilHistory,
        soilHistoryRange,
        setSoilHistoryRange,
        integrations,
        backendOnline,
        errorMsg,
        refreshAll,
        applyScenario,
        updateSimulatedInputs,
        updateSoilThresholds,
        togglePump,
        switchIrrigationMode,
        saveSettings,
        ackAlert,
      }}
    >
      {children}
    </TwinContext.Provider>
  )
}

export function useTwin() {
  const ctx = useContext(TwinContext)
  if (!ctx) throw new Error('useTwin must be used inside TwinProvider')
  return ctx
}
