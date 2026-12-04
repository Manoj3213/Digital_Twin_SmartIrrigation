import React from 'react'
import { Cpu, FlaskConical, AlertTriangle } from 'lucide-react'
import { useTwin } from '@/context/TwinContext'

export const DataModeBanner: React.FC = () => {
  const { latest, backendOnline, errorMsg } = useTwin()

  if (!backendOnline) {
    return (
      <div className="mb-4 flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
        <AlertTriangle className="h-5 w-5 shrink-0 text-red-600" />
        <div>
          <span className="font-semibold">Backend Disconnected:</span> {errorMsg}
        </div>
      </div>
    )
  }

  if (!latest) return null

  if (latest.data_mode === 'hardware') {
    return (
      <div
        className={`mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-sm ${
          latest.hardware_online
            ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
            : 'border-amber-200 bg-amber-50 text-amber-900'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <Cpu className="h-4 w-4 shrink-0" />
          <span className="font-semibold">
            {latest.hardware_online ? 'ESP32 Hardware Mode (Live Telemetry)' : 'ESP32 Hardware Mode (Offline / Waiting)'}
          </span>
          <span className="text-xs opacity-85">
            {latest.hardware_online
              ? `Device ${latest.reading?.device_id} · Updated ${latest.seconds_since_last_reading}s ago`
              : latest.message}
          </span>
        </div>
        <span className="badge-hardware">ACTUAL HARDWARE DATA</span>
      </div>
    )
  }

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-2.5 text-sm text-amber-900">
      <div className="flex items-center gap-2.5">
        <FlaskConical className="h-4 w-4 shrink-0 text-amber-600" />
        <span className="font-semibold">Simulation Mode Active</span>
        <span className="text-xs text-amber-800">
          Demonstrating physical thermodynamics & irrigation logic (not real ESP32 hardware readings). Switch to Hardware Mode in Settings when ESP32 is connected.
        </span>
      </div>
      <span className="badge-simulation">SIMULATION MODE</span>
    </div>
  )
}
