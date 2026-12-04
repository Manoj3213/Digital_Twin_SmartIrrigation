import React, { useEffect, useState } from 'react'
import { Bar, Line } from 'react-chartjs-2'
import { BrainCircuit, CalendarClock, Droplets, RefreshCw, Sparkles, Sun } from 'lucide-react'
import { twinApi } from '@/api/client'
import { useLanguage } from '@/context/LanguageContext'
import type { PredictionResponse } from '@/types/twin'

export const Predictions: React.FC = () => {
  const { t } = useLanguage()
  const [pred, setPred] = useState<PredictionResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [whatIf, setWhatIf] = useState({
    temperature_c: 31,
    humidity_pct: 74,
    soil_moisture_pct: 33,
    solar_power_w: 120,
    battery_level_pct: 80,
    water_tank_liters: 26,
  })

  const loadLivePrediction = async (retriesLeft = 1) => {
    setLoading(true)
    setError(null)
    try {
      const res = await twinApi.getPredictions()
      setPred(res)
    } catch (err: any) {
      if (retriesLeft > 0) {
        await new Promise((r) => setTimeout(r, 1500))
        return loadLivePrediction(retriesLeft - 1)
      }
      setError(err?.response?.data?.error || err?.message || 'Could not load AI predictions.')
    } finally {
      setLoading(false)
    }
  }

  const runWhatIf = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const res = await twinApi.predictCustom(whatIf)
      setPred(res)
      setError(null)
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || 'Could not compute What-If prediction.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadLivePrediction()
  }, [])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">{t('predTitle')}</h2>
          <p className="text-xs text-slate-500">
            {t('predDesc')}
          </p>
        </div>
        <button
          onClick={() => loadLivePrediction()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> {t('predictNowBtn')}
        </button>
      </div>

      {loading && !pred && (
        <div className="card p-6 text-center text-sm text-slate-500">
          Loading AI predictions & 24-hour irrigation schedule...
        </div>
      )}

      {error && <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{error}</div>}

      {pred && (
        <>
          {/* Summary KPIs */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="card p-4">
              <p className="text-xs font-semibold text-slate-500">{t('predWaterKpi')}</p>
              <p className="mt-1 flex items-baseline gap-1 text-2xl font-bold text-sky-700">
                {pred.predicted_24h_water_liters} <span className="text-sm font-medium">L</span>
              </p>
              <p className="mt-1 text-xs text-slate-500">Current rate: {pred.current_awh_rate_lph} L/hr</p>
            </div>

            <div className="card p-4">
              <p className="text-xs font-semibold text-slate-500">{t('predSoilKpi')}</p>
              <p className="mt-1 flex items-baseline gap-1 text-2xl font-bold text-emerald-700">
                {pred.predicted_24h_soil_moisture_pct} <span className="text-sm font-medium">%</span>
              </p>
              <p className="mt-1 text-xs text-slate-500">6h estimate (no pump): {pred.predicted_6h_soil_moisture_pct}%</p>
            </div>

            <div className="card p-4">
              <p className="text-xs font-semibold text-slate-500">{t('irrigReqKpi')}</p>
              <p className="mt-1 flex items-baseline gap-1 text-2xl font-bold text-slate-900">
                {pred.irrigation_requirement_liters} <span className="text-sm font-medium">L</span>
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Urgency: <span className="font-bold text-amber-700">{pred.urgency}</span> · ~{pred.recommended_pump_minutes} min
              </p>
            </div>

            <div className="card p-4">
              <p className="text-xs font-semibold text-slate-500">{t('solarBudgetKpi')}</p>
              <p className="mt-1 flex items-baseline gap-1 text-2xl font-bold text-amber-600">
                {pred.solar_forecast_24h_wh} <span className="text-sm font-medium">Wh</span>
              </p>
              <p className="mt-1 text-xs text-slate-500">Battery AWG autonomy: {pred.battery_autonomy_hours} hrs</p>
            </div>
          </div>

          {/* Recommended Schedule Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <div className="flex items-center gap-3">
              <CalendarClock className="h-6 w-6 text-emerald-700" />
              <div>
                <p className="text-xs font-semibold uppercase text-emerald-800">{t('recScheduleTitle')}</p>
                <p className="text-sm font-bold text-emerald-950">{pred.recommended_schedule_window}</p>
              </div>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                pred.tank_covers_requirement ? 'bg-emerald-200 text-emerald-900' : 'bg-amber-200 text-amber-900'
              }`}
            >
              {pred.tank_covers_requirement ? 'Tank Reserve Sufficient' : 'AWH Replenishment Required'}
            </span>
          </div>

          {/* Charts */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card p-5">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
                <Droplets className="h-4 w-4 text-sky-600" />
                24-Hour Soil Moisture Forecast (With vs Without Irrigation)
              </h3>
              <div className="h-64">
                <Line
                  data={{
                    labels: pred.horizon.labels,
                    datasets: [
                      {
                        label: 'With Recommended Irrigation (%)',
                        data: pred.horizon.soil_with_irrigation_pct,
                        borderColor: '#16a34a',
                        backgroundColor: 'rgba(22, 163, 74, 0.14)',
                        fill: true,
                        tension: 0.35,
                      },
                      {
                        label: 'Without Irrigation (%)',
                        data: pred.horizon.soil_without_irrigation_pct,
                        borderColor: '#ef4444',
                        borderDash: [5, 5],
                        tension: 0.35,
                      },
                    ],
                  }}
                  options={{ responsive: true, maintainAspectRatio: false, scales: { y: { min: 0, max: 90 } } }}
                />
              </div>
            </div>

            <div className="card p-5">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
                <Sun className="h-4 w-4 text-amber-500" />
                Predicted AWH Condensation Rate (L/hr) & Solar Power (W)
              </h3>
              <div className="h-64">
                <Bar
                  data={{
                    labels: pred.horizon.labels,
                    datasets: [
                      {
                        label: 'AWH Yield (L/hr × 100)',
                        data: pred.horizon.awh_rate_lph.map((v) => Number((v * 100).toFixed(1))),
                        backgroundColor: 'rgba(14, 165, 233, 0.7)',
                        borderRadius: 6,
                      },
                      {
                        label: 'Solar Power (W)',
                        data: pred.horizon.solar_power_w,
                        backgroundColor: 'rgba(245, 158, 11, 0.65)',
                        borderRadius: 6,
                      },
                    ],
                  }}
                  options={{ responsive: true, maintainAspectRatio: false }}
                />
              </div>
            </div>
          </div>

          {/* Explanations & Model Metrics */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card p-5">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Sparkles className="h-4 w-4 text-emerald-600" />
                {t('aiExplainTitle')}
              </h3>
              <ul className="mt-3 space-y-2.5 text-sm text-slate-700">
                {pred.explanations.map((line, i) => (
                  <li key={i} className="rounded-lg bg-slate-50 px-3 py-2 text-xs leading-relaxed">
                    {line}
                  </li>
                ))}
              </ul>
              {pred.model_metrics && (
                <div className="mt-4 flex flex-wrap gap-2 text-[11px] text-slate-500">
                  {Object.entries(pred.model_metrics).map(([name, m]) => (
                    <span key={name} className="rounded border border-slate-200 px-2 py-1">
                      {name}: {m.algorithm} (R² = {m.r2})
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Interactive What-If Predictor */}
            <form onSubmit={runWhatIf} className="card p-5">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <BrainCircuit className="h-4 w-4 text-sky-600" />
                {t('whatIfTitle')}
              </h3>
              <p className="mt-1 text-xs text-slate-500">Test custom climate & sensor inputs on the Scikit-learn models</p>
              <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                {[
                  { key: 'temperature_c', label: 'Temp (°C)' },
                  { key: 'humidity_pct', label: 'Humidity (%)' },
                  { key: 'soil_moisture_pct', label: 'Soil Moisture (%)' },
                  { key: 'solar_power_w', label: 'Solar Power (W)' },
                  { key: 'battery_level_pct', label: 'Battery (%)' },
                  { key: 'water_tank_liters', label: 'Tank Water (L)' },
                ].map((f) => (
                  <label key={f.key} className="block">
                    <span className="font-medium text-slate-600">{f.label}</span>
                    <input
                      type="number"
                      step="0.5"
                      value={whatIf[f.key as keyof typeof whatIf]}
                      onChange={(e) => setWhatIf((p) => ({ ...p, [f.key]: Number(e.target.value) }))}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                    />
                  </label>
                ))}
              </div>
              <button
                type="submit"
                disabled={loading}
                className="mt-4 w-full rounded-xl bg-sky-600 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
              >
                {loading ? 'Running Scikit-learn Inference...' : t('runWhatIfBtn')}
              </button>
            </form>
          </div>
        </>
      )}
    </div>
  )
}
