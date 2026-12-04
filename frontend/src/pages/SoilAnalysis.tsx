import React, { useEffect, useState } from 'react'
import { Line } from 'react-chartjs-2'
import { CheckCircle2, History, SlidersHorizontal } from 'lucide-react'
import { useTwin } from '@/context/TwinContext'
import { useLanguage } from '@/context/LanguageContext'
import { AiSoilDetectionPanel } from '@/components/soil/AiSoilDetectionPanel'
import { SoilMoistureGauge } from '@/components/soil/SoilMoistureGauge'

const CONDITION_TO_SCORE: Record<string, number> = {
  'DRY SOIL': 18,
  'MODERATELY MOIST SOIL': 42,
  'MOIST SOIL': 66,
  'VERY WET SOIL': 88,
}

export const SoilAnalysis: React.FC = () => {
  const { t } = useLanguage()
  const {
    soilLatest,
    soilHistory,
    soilHistoryRange,
    setSoilHistoryRange,
    config,
    updateSoilThresholds,
  } = useTwin()

  const [cropType, setCropType] = useState(config?.crop_type || 'Maize / Sweetcorn')
  const [soilType, setSoilType] = useState(config?.soil_type || 'Red Loam')
  const [useCustom, setUseCustom] = useState(Boolean(config?.use_custom_thresholds))
  const [minPct, setMinPct] = useState(config?.soil_moisture_min ?? 35)
  const [targetPct, setTargetPct] = useState(config?.soil_moisture_target ?? 62)
  const [waterlogPct, setWaterlogPct] = useState(config?.waterlogging_threshold ?? 78)
  const [savedNotice, setSavedNotice] = useState(false)

  useEffect(() => {
    if (!config) return
    setCropType(config.crop_type)
    setSoilType(config.soil_type || 'Red Loam')
    setUseCustom(Boolean(config.use_custom_thresholds))
    setMinPct(config.soil_moisture_min)
    setTargetPct(config.soil_moisture_target)
    setWaterlogPct(config.waterlogging_threshold ?? 78)
  }, [config])

  const handleSaveThresholds = async (e: React.FormEvent) => {
    e.preventDefault()
    await updateSoilThresholds({
      crop_type: cropType,
      soil_type: soilType,
      use_custom_thresholds: useCustom,
      soil_moisture_min: minPct,
      soil_moisture_target: targetPct,
      waterlogging_threshold: waterlogPct,
    })
    setSavedNotice(true)
    setTimeout(() => setSavedNotice(false), 2500)
  }

  const ordered = [...soilHistory].reverse()
  const chartLabels = ordered.map((r) =>
    new Date(r.analysis_timestamp).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
  )
  const chartValues = ordered.map((r) =>
    r.moisture_percentage != null ? r.moisture_percentage : CONDITION_TO_SCORE[r.predicted_condition.toUpperCase()] ?? 0,
  )

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">{t('soilPageTitle')}</h2>
        <p className="text-xs text-slate-500">
          {t('soilPageDesc')}
        </p>
      </div>

      {/* Main Upload / Camera / Analysis Panel */}
      <AiSoilDetectionPanel />

      {/* Gauge + Crop & Soil Specific Threshold Configurator */}
      <div className="grid gap-6 lg:grid-cols-3">
        <SoilMoistureGauge
          moisturePct={soilLatest?.latest?.moisture_percentage}
          condition={soilLatest?.latest?.predicted_condition}
          confidence={soilLatest?.latest?.classification_confidence}
          timestamp={soilLatest?.latest?.analysis_timestamp}
        />

        <form onSubmit={handleSaveThresholds} className="card p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <SlidersHorizontal className="h-4 w-4 text-emerald-700" />
              {t('threshTitle')}
            </h3>
            {savedNotice && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" /> Thresholds updated
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Irrigation recommendations adjust automatically for crop water demand and soil water-retention characteristics.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block text-xs">
              <span className="font-semibold text-slate-700">{t('cropTypeLabel')}</span>
              <select
                value={cropType}
                onChange={(e) => setCropType(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {(soilLatest?.crop_options ?? ['Maize / Sweetcorn', 'Millets (Semi-Arid)', 'Rice / Paddy', 'Tomato / Vegetables', 'Wheat']).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>

            <label className="block text-xs">
              <span className="font-semibold text-slate-700">{t('soilTypeLabel')}</span>
              <select
                value={soilType}
                onChange={(e) => setSoilType(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {(soilLatest?.soil_options ?? ['Sandy Loam', 'Red Loam', 'Clay Loam', 'Black Cotton (Clay)']).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
          </div>

          <label className="mt-3 flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={useCustom}
              onChange={(e) => setUseCustom(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600"
            />
            Override preset crop profile with custom moisture thresholds (%)
          </label>

          {useCustom && (
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <label className="block text-xs">
                <span className="font-semibold text-slate-600">Min Moisture (%)</span>
                <input
                  type="number"
                  value={minPct}
                  onChange={(e) => setMinPct(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                />
              </label>
              <label className="block text-xs">
                <span className="font-semibold text-slate-600">Target Moisture (%)</span>
                <input
                  type="number"
                  value={targetPct}
                  onChange={(e) => setTargetPct(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                />
              </label>
              <label className="block text-xs">
                <span className="font-semibold text-slate-600">Waterlogging Limit (%)</span>
                <input
                  type="number"
                  value={waterlogPct}
                  onChange={(e) => setWaterlogPct(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                />
              </label>
            </div>
          )}

          {soilLatest?.thresholds && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
              <span>
                Effective thresholds: Min <strong>{soilLatest.thresholds.effective_min_pct}%</strong> · Target{' '}
                <strong>{soilLatest.thresholds.effective_target_pct}%</strong> · Waterlogging{' '}
                <strong>{soilLatest.thresholds.effective_waterlogging_pct}%</strong>
              </span>
              <button
                type="submit"
                className="rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                {t('saveThreshBtn')}
              </button>
            </div>
          )}
        </form>
      </div>

      {/* Historical AI Graph (Daily / Weekly / All) */}
      <div className="card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Historical AI Soil Moisture Predictions</h3>
            <p className="text-xs text-slate-500">Stored in SQLite `soil_analysis` table (Daily, Weekly, or All)</p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs">
            {(['daily', 'weekly', 'all'] as const).map((r) => (
              <button
                key={r}
                onClick={() => setSoilHistoryRange(r)}
                className={`rounded-md px-3 py-1 font-semibold capitalize ${
                  soilHistoryRange === r ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-white'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
        {ordered.length === 0 ? (
          <p className="py-10 text-center text-xs text-slate-400">
            No historical AI soil analyses recorded yet for this range.
          </p>
        ) : (
          <div className="h-64">
            <Line
              data={{
                labels: chartLabels,
                datasets: [
                  {
                    label: 'AI Moisture (%) / Condition Score',
                    data: chartValues,
                    borderColor: '#15803d',
                    backgroundColor: 'rgba(21, 128, 61, 0.15)',
                    fill: true,
                    tension: 0.3,
                  },
                ],
              }}
              options={{ responsive: true, maintainAspectRatio: false, scales: { y: { min: 0, max: 100 } } }}
            />
          </div>
        )}
      </div>

      {/* Previous Analyses Table */}
      <div className="card overflow-hidden">
        <div className="card-header">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <History className="h-4 w-4 text-emerald-700" />
            {t('prevAnalysesTitle')} ({soilHistory.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Date & Time</th>
                <th className="px-4 py-2.5">Image</th>
                <th className="px-4 py-2.5">Condition</th>
                <th className="px-4 py-2.5">Moisture %</th>
                <th className="px-4 py-2.5">Confidence</th>
                <th className="px-4 py-2.5">Irrigation Status</th>
                <th className="px-4 py-2.5">Model</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {soilHistory.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-slate-400">
                    No soil analyses saved yet.
                  </td>
                </tr>
              ) : (
                soilHistory.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2 text-slate-600">{new Date(row.analysis_timestamp).toLocaleString()}</td>
                    <td className="px-4 py-2 font-medium text-slate-800">{row.image_filename}</td>
                    <td className="px-4 py-2 font-bold">{row.predicted_condition}</td>
                    <td className="px-4 py-2">
                      {row.moisture_percentage != null ? `${row.moisture_percentage.toFixed(1)}%` : 'Category Only'}
                    </td>
                    <td className="px-4 py-2">{row.classification_confidence.toFixed(1)}%</td>
                    <td className="px-4 py-2 font-semibold text-emerald-700">{row.irrigation_status}</td>
                    <td className="px-4 py-2 text-slate-500">{row.model_version}</td>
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
