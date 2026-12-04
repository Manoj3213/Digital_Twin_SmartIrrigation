import React from 'react'
import {
  Activity,
  CloudOff,
  Cpu,
  Database,
  Droplets,
  FlaskConical,
  Power,
  Sliders,
  WifiOff,
} from 'lucide-react'
import { useDemoIrrigation } from '@/context/DemoIrrigationContext'

export const AutoIrrigationDemoCard: React.FC = () => {
  const {
    simMoisture,
    setSimMoisture,
    thresholdPct,
    setThresholdPct,
    controlMode,
    setControlMode,
    manualPumpOn,
    setManualPumpOn,
    simulatedPumpOn,
  } = useDemoIrrigation()

  const belowThreshold = simMoisture < thresholdPct

  return (
    <section className="card overflow-hidden border-emerald-200">
      {/* Header */}
      <div className="card-header flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-emerald-50 via-white to-emerald-50/70">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <Droplets className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Automatic Irrigation Control (Demo Mode)
            </h3>
            <p className="text-xs text-slate-500">
              Software simulation only — demonstrates threshold-driven ON/OFF logic without sending commands to physical hardware
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
            <FlaskConical className="h-3.5 w-3.5 text-amber-600" />
            Simulation Mode
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
              simulatedPumpOn
                ? 'border-emerald-300 bg-emerald-100 text-emerald-800'
                : 'border-red-300 bg-red-50 text-red-700'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                simulatedPumpOn ? 'animate-pulse bg-emerald-600' : 'bg-red-500'
              }`}
            />
            Pump: {simulatedPumpOn ? 'ON (Simulated)' : 'OFF (Simulated)'}
          </span>
        </div>
      </div>

      <div className="card-body space-y-5">
        {/* Offline / Demo Mode Indicator Bar */}
        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-amber-800">
            Offline / Demo Mode Indicator (No Physical Hardware Link)
          </p>
          <div className="grid gap-2 text-xs sm:grid-cols-2 xl:grid-cols-4">
            <div className="flex items-center justify-between rounded-lg border border-red-200 bg-white px-3 py-2">
              <span className="flex items-center gap-1.5 font-medium text-slate-600">
                <WifiOff className="h-3.5 w-3.5 text-red-500" />
                Internet
              </span>
              <span className="font-bold text-red-700">Not Connected (Demo)</span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-red-200 bg-white px-3 py-2">
              <span className="flex items-center gap-1.5 font-medium text-slate-600">
                <Cpu className="h-3.5 w-3.5 text-red-500" />
                ESP32
              </span>
              <span className="font-bold text-red-700">Not Connected</span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-amber-200 bg-white px-3 py-2">
              <span className="flex items-center gap-1.5 font-medium text-slate-600">
                <Database className="h-3.5 w-3.5 text-amber-600" />
                Data Source
              </span>
              <span className="font-bold text-amber-700">Synthetic Data</span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-red-200 bg-white px-3 py-2">
              <span className="flex items-center gap-1.5 font-medium text-slate-600">
                <CloudOff className="h-3.5 w-3.5 text-red-500" />
                Cloud Sync
              </span>
              <span className="font-bold text-red-700">Unavailable</span>
            </div>
          </div>
        </div>

        {/* 6 Live Status Fields */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <div
            className={`rounded-xl border p-3.5 ${
              belowThreshold
                ? 'border-amber-200 bg-amber-50/50'
                : 'border-emerald-200 bg-emerald-50/50'
            }`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Soil Moisture
            </p>
            <p
              className={`mt-1 text-2xl font-bold ${
                belowThreshold ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {simMoisture}%
            </p>
            <p className="mt-0.5 text-[11px] text-slate-600">
              Simulated sensor ({belowThreshold ? 'Below threshold' : 'Sufficient'})
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Required Threshold
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{thresholdPct}%</p>
            <p className="mt-0.5 text-[11px] text-slate-500">Default 40% trigger</p>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Control Mode
            </p>
            <p className="mt-1 text-lg font-bold capitalize text-emerald-800">{controlMode}</p>
            <p className="mt-0.5 text-[11px] text-slate-600">
              {controlMode === 'automatic' ? 'Auto threshold logic' : 'Manual demo switch'}
            </p>
          </div>

          <div
            className={`rounded-xl border p-3.5 ${
              simulatedPumpOn
                ? 'border-emerald-300 bg-emerald-50'
                : 'border-red-200 bg-red-50/60'
            }`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Pump Status
            </p>
            <p
              className={`mt-1 text-lg font-bold ${
                simulatedPumpOn ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {simulatedPumpOn ? 'ON (Simulated)' : 'OFF (Simulated)'}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-600">
              {simulatedPumpOn ? 'Simulated watering active' : 'Simulated standby'}
            </p>
          </div>

          <div className="rounded-xl border border-red-200 bg-red-50/40 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              ESP32 Connection
            </p>
            <p className="mt-1 text-lg font-bold text-red-700">Not Connected</p>
            <p className="mt-0.5 text-[11px] text-slate-500">No physical hardware</p>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Operating Status
            </p>
            <p className="mt-1 text-lg font-bold text-amber-800">Simulation Mode</p>
            <p className="mt-0.5 text-[11px] text-slate-600">Software demo active</p>
          </div>
        </div>

        {/* Interactive Simulation Controls: Moisture Slider + Mode & Manual Controls */}
        <div className="grid gap-5 lg:grid-cols-2">
          {/* Left: Simulated Soil Moisture Slider & Input */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="demo-soil-slider"
                className="flex items-center gap-1.5 text-xs font-bold text-slate-800"
              >
                <Activity className="h-4 w-4 text-emerald-700" />
                Adjust Simulated Soil Moisture (%)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={simMoisture}
                  onChange={(e) => setSimMoisture(Number(e.target.value))}
                  aria-label="Simulated soil moisture numeric input"
                  className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-right text-sm font-bold text-slate-900"
                />
                <span className="text-xs font-semibold text-slate-500">%</span>
              </div>
            </div>

            <input
              id="demo-soil-slider"
              type="range"
              min={0}
              max={100}
              value={simMoisture}
              onChange={(e) => setSimMoisture(Number(e.target.value))}
              className="mt-3 h-2 w-full cursor-pointer accent-emerald-600"
            />

            <div className="mt-1.5 flex justify-between text-[11px] text-slate-500">
              <span>0% (Very Dry)</span>
              <span className="font-semibold text-amber-700">Threshold: {thresholdPct}%</span>
              <span>100% (Saturated)</span>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {[
                  { label: 'Dry (25%)', val: 25 },
                  { label: 'Threshold (40%)', val: 40 },
                  { label: 'Moist (65%)', val: 65 },
                ].map((preset) => (
                  <button
                    key={preset.val}
                    type="button"
                    onClick={() => setSimMoisture(preset.val)}
                    className={`rounded-lg border px-2.5 py-1 font-semibold transition ${
                      simMoisture === preset.val
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-emerald-50'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {thresholdPct !== 40 && (
                <button
                  type="button"
                  onClick={() => setThresholdPct(40)}
                  className="text-[11px] font-semibold text-emerald-700 hover:underline"
                >
                  Reset Threshold to 40%
                </button>
              )}
            </div>
          </div>

          {/* Right: Control Mode Switcher & Simulated Manual Pump Switch */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Sliders className="h-4 w-4 text-emerald-700" />
                  Control Mode Selection
                </span>
                <span className="text-[11px] font-semibold text-slate-500">
                  Active: {controlMode === 'automatic' ? 'Automatic Mode' : 'Manual Mode'}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setControlMode('automatic')}
                  className={`rounded-xl border py-2 text-xs font-bold transition ${
                    controlMode === 'automatic'
                      ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Automatic Mode
                </button>
                <button
                  type="button"
                  onClick={() => setControlMode('manual')}
                  className={`rounded-xl border py-2 text-xs font-bold transition ${
                    controlMode === 'manual'
                      ? 'border-amber-600 bg-amber-600 text-white shadow-xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Manual Mode
                </button>
              </div>

              <p className="mt-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
                {controlMode === 'automatic' ? (
                  <>
                    <strong>Automatic Rule:</strong> Soil moisture ({simMoisture}%){' '}
                    {belowThreshold ? `< ${thresholdPct}%` : `>= ${thresholdPct}%`} → Simulated Pump{' '}
                    <span className={simulatedPumpOn ? 'font-bold text-emerald-700' : 'font-bold text-red-700'}>
                      {simulatedPumpOn ? 'ON (Simulated)' : 'OFF (Simulated)'}
                    </span>
                    .
                  </>
                ) : (
                  <>
                    <strong>Manual Override:</strong> Threshold auto-switching is paused. Use the manual buttons below
                    to toggle the simulated pump ON or OFF.
                  </>
                )}
              </p>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5 border-t border-slate-200 pt-3">
              <button
                type="button"
                disabled={controlMode === 'automatic' || (controlMode === 'manual' && manualPumpOn)}
                onClick={() => setManualPumpOn(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Power className="h-3.5 w-3.5" />
                Manual Pump ON (Simulated)
              </button>
              <button
                type="button"
                disabled={controlMode === 'automatic' || (controlMode === 'manual' && !manualPumpOn)}
                onClick={() => setManualPumpOn(false)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Power className="h-3.5 w-3.5" />
                Manual Pump OFF (Simulated)
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
