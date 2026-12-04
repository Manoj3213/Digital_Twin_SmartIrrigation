import React, { createContext, useContext, useState } from 'react'

export type DemoControlMode = 'automatic' | 'manual'

interface DemoIrrigationContextValue {
  simMoisture: number
  setSimMoisture: (val: number) => void
  thresholdPct: number
  setThresholdPct: (val: number) => void
  controlMode: DemoControlMode
  setControlMode: (mode: DemoControlMode) => void
  manualPumpOn: boolean
  setManualPumpOn: (on: boolean) => void
  simulatedPumpOn: boolean
}

const DemoIrrigationContext = createContext<DemoIrrigationContextValue | undefined>(undefined)

function clampPct(v: number): number {
  if (!Number.isFinite(v)) return 0
  return Math.max(0, Math.min(100, Math.round(v)))
}

export const DemoIrrigationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [simMoisture, setSimMoistureState] = useState<number>(() => {
    const raw = localStorage.getItem('awh_demo_moisture')
    const parsed = raw !== null ? Number(raw) : 34
    return Number.isFinite(parsed) ? clampPct(parsed) : 34
  })

  const [thresholdPct, setThresholdPctState] = useState<number>(() => {
    const raw = localStorage.getItem('awh_demo_threshold')
    const parsed = raw !== null ? Number(raw) : 40
    return Number.isFinite(parsed) ? clampPct(parsed) : 40
  })

  const [controlMode, setControlModeState] = useState<DemoControlMode>(() => {
    const saved = localStorage.getItem('awh_demo_mode')
    return saved === 'manual' ? 'manual' : 'automatic'
  })

  const [manualPumpOn, setManualPumpOnState] = useState<boolean>(() => {
    return localStorage.getItem('awh_demo_manual_pump') === 'true'
  })

  const setSimMoisture = (val: number) => {
    const clamped = clampPct(val)
    setSimMoistureState(clamped)
    localStorage.setItem('awh_demo_moisture', String(clamped))
  }

  const setThresholdPct = (val: number) => {
    const clamped = clampPct(val)
    setThresholdPctState(clamped)
    localStorage.setItem('awh_demo_threshold', String(clamped))
  }

  const setControlMode = (mode: DemoControlMode) => {
    setControlModeState(mode)
    localStorage.setItem('awh_demo_mode', mode)
  }

  const setManualPumpOn = (on: boolean) => {
    setManualPumpOnState(on)
    localStorage.setItem('awh_demo_manual_pump', String(on))
  }

  // Purely synthetic software logic: below threshold -> Simulated Pump ON, >= threshold -> Simulated Pump OFF
  const simulatedPumpOn = controlMode === 'automatic' ? simMoisture < thresholdPct : manualPumpOn

  return (
    <DemoIrrigationContext.Provider
      value={{
        simMoisture,
        setSimMoisture,
        thresholdPct,
        setThresholdPct,
        controlMode,
        setControlMode,
        manualPumpOn,
        setManualPumpOn,
        simulatedPumpOn,
      }}
    >
      {children}
    </DemoIrrigationContext.Provider>
  )
}

export function useDemoIrrigation() {
  const ctx = useContext(DemoIrrigationContext)
  if (!ctx) throw new Error('useDemoIrrigation must be used inside DemoIrrigationProvider')
  return ctx
}
