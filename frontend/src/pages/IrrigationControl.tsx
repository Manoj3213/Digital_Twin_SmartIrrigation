import React, { useEffect, useState } from 'react'
import { Droplets, ShieldAlert, CheckCircle2, Clock, Power, Sliders } from 'lucide-react'
import { twinApi } from '@/api/client'
import { useTwin } from '@/context/TwinContext'
import { useLanguage } from '@/context/LanguageContext'
import { AutoIrrigationDemoCard } from '@/components/irrigation/AutoIrrigationDemoCard'
import type { IrrigationEvent } from '@/types/twin'

export const IrrigationControl: React.FC = () => {
  const { t } = useLanguage()
  const { pump, reading, togglePump, switchIrrigationMode } = useTwin()
  const [events, setEvents] = useState<IrrigationEvent[]>([])
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const loadHistory = async () => {
    try {
      const res = await twinApi.getIrrigationHistory(40)
      setEvents(res.events || [])
    } catch {
      // handled by context banner
    }
  }

  useEffect(() => {
    loadHistory()
  }, [pump?.is_on, pump?.mode])

  const handlePumpToggle = async (desiredOn: boolean) => {
    setBusy(true)
    setFeedback(null)
    const res = await togglePump(desiredOn, desiredOn ? 'Manual ON from Irrigation Control' : 'Manual OFF from Irrigation Control')
    setBusy(false)
    if (res.ok) {
      setFeedback({ ok: true, msg: `Pump command (${desiredOn ? 'ON' : 'OFF'}) sent cleanly.` })
    } else {
      setFeedback({ ok: false, msg: res.error || 'Safety interlock prevented pump activation.' })
    }
    loadHistory()
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">{t('irrigCtrlTitle')}</h2>
        <p className="text-xs text-slate-500">
          {t('irrigCtrlDesc')}
        </p>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
            feedback.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          {feedback.ok ? <CheckCircle2 className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />}
          <span>{feedback.msg}</span>
        </div>
      )}

      {pump?.blocked_reason && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            <strong>Interlock Notice:</strong> {pump.blocked_reason}
          </span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Mode Selector */}
        <div className="card p-5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Sliders className="h-4 w-4 text-sky-600" />
            {t('controlModeTitle')}
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Automatic mode starts below {pump?.soil_moisture_min ?? 35}% soil moisture and stops at{' '}
            {pump?.soil_moisture_target ?? 62}%.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {(['auto', 'manual'] as const).map((m) => (
              <button
                key={m}
                onClick={() => switchIrrigationMode(m)}
                className={`rounded-xl border py-2.5 text-sm font-semibold uppercase transition ${
                  pump?.mode === m
                    ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <div className="mt-4 space-y-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
            <div className="flex justify-between">
              <span>Current Soil Moisture (AI / Sensor)</span>
              <span className="font-bold text-slate-900">
                {reading?.soil_moisture_pct != null
                  ? `${reading.soil_moisture_pct}%`
                  : reading?.soil_condition || 'Awaiting AI Photo'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Start Threshold</span>
              <span className="font-semibold">{pump?.soil_moisture_min ?? 35}%</span>
            </div>
            <div className="flex justify-between">
              <span>Target Stop Threshold</span>
              <span className="font-semibold">{pump?.soil_moisture_target ?? 62}%</span>
            </div>
          </div>
        </div>

        {/* Pump Switch & Safety Checks */}
        <div className="card p-5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Power className="h-4 w-4 text-emerald-600" />
            {t('pumpActuatorTitle')}
          </h3>
          <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div>
              <p className="text-xs text-slate-500">Current Pump State</p>
              <p className={`text-2xl font-bold ${pump?.is_on ? 'text-emerald-600' : 'text-slate-700'}`}>
                {pump?.is_on ? 'ON · IRRIGATING' : 'OFF · STANDBY'}
              </p>
            </div>
            <span
              className={`h-4 w-4 rounded-full ${
                pump?.is_on ? 'animate-pulse bg-emerald-500 shadow-[0_0_10px_#22c55e]' : 'bg-slate-300'
              }`}
            />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <button
              disabled={busy || Boolean(pump?.is_on)}
              onClick={() => handlePumpToggle(true)}
              className="rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {t('startPumpBtn')}
            </button>
            <button
              disabled={busy || !pump?.is_on}
              onClick={() => handlePumpToggle(false)}
              className="rounded-xl bg-red-600 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {t('stopPumpBtn')}
            </button>
          </div>

          <p className="mt-3 text-xs text-slate-500">
            Hardware Confirmation:{' '}
            <span className="font-semibold text-slate-800">
              {pump?.hardware_ack_pending
                ? 'Pending ESP32 ACK...'
                : pump?.confirmed_hardware_state
                ? 'Confirmed ON'
                : 'Confirmed OFF'}
            </span>
          </p>
        </div>

        {/* Safety Interlock Checklist */}
        <div className="card p-5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Droplets className="h-4 w-4 text-sky-600" />
            {t('safetyInterlocksTitle')}
          </h3>
          <div className="mt-4 space-y-3 text-xs">
            <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5">
              <span>Tank Water Availability</span>
              <span className={`font-bold ${pump?.water_available ? 'text-emerald-600' : 'text-red-600'}`}>
                {pump?.water_available ? `OK (${pump.tank_level_pct.toFixed(1)}%)` : 'LOCKED (LOW WATER)'}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5">
              <span>Battery Reserve Interlock</span>
              <span className={`font-bold ${pump?.battery_ok ? 'text-emerald-600' : 'text-red-600'}`}>
                {pump?.battery_ok ? `OK (${pump.battery_level_pct.toFixed(1)}%)` : 'LOW BATTERY'}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5">
              <span>Flow Rate</span>
              <span className="font-bold text-sky-700">{pump?.flow_rate_lpm ?? 0} L/min</span>
            </div>
          </div>
          {pump?.last_reason && (
            <p className="mt-3 text-xs text-slate-500">
              Last event: <span className="text-slate-700">{pump.last_reason}</span>
            </p>
          )}
        </div>
      </div>

      {/* Automatic Irrigation Control (Demo Mode) */}
      <AutoIrrigationDemoCard />

      {/* Irrigation History */}
      <div className="card overflow-hidden">
        <div className="card-header">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Clock className="h-4 w-4 text-sky-600" />
            {t('irrigHistTitle')}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Timestamp</th>
                <th className="px-4 py-2.5">Action</th>
                <th className="px-4 py-2.5">Mode</th>
                <th className="px-4 py-2.5">Soil</th>
                <th className="px-4 py-2.5">Tank</th>
                <th className="px-4 py-2.5">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {events.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                    No irrigation events recorded yet.
                  </td>
                </tr>
              ) : (
                events.map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2 text-slate-500">{new Date(ev.timestamp).toLocaleString()}</td>
                    <td className="px-4 py-2 font-bold">{ev.action}</td>
                    <td className="px-4 py-2 uppercase">{ev.mode}</td>
                    <td className="px-4 py-2">{ev.soil_moisture_pct != null ? `${ev.soil_moisture_pct}%` : '--'}</td>
                    <td className="px-4 py-2">{ev.tank_level_pct != null ? `${ev.tank_level_pct}%` : '--'}</td>
                    <td className="px-4 py-2 text-slate-700">{ev.reason}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
