import React, { useState } from 'react'
import { Line } from 'react-chartjs-2'
import {
  Thermometer,
  Droplets,
  Sprout,
  Sun,
  BatteryCharging,
  Waves,
  Gauge,
  Power,
  FlaskConical,
  AlertTriangle,
  SlidersHorizontal,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTwin } from '@/context/TwinContext'
import { useLanguage } from '@/context/LanguageContext'
import { MetricCard } from '@/components/ui/MetricCard'
import { AiSoilDetectionPanel } from '@/components/soil/AiSoilDetectionPanel'
import { SoilMoistureGauge } from '@/components/soil/SoilMoistureGauge'
import { AutoIrrigationDemoCard } from '@/components/irrigation/AutoIrrigationDemoCard'

const CONDITION_TO_SCORE: Record<string, number> = {
  'DRY SOIL': 18,
  'MODERATELY MOIST SOIL': 42,
  'MOIST SOIL': 66,
  'VERY WET SOIL': 88,
}

export const Dashboard: React.FC = () => {
  const { t } = useLanguage()
  const {
    latest,
    reading,
    pump,
    history,
    alerts,
    soilLatest,
    soilHistory,
    soilHistoryRange,
    setSoilHistoryRange,
    applyScenario,
    updateSimulatedInputs,
    togglePump,
  } = useTwin()

  const activeAlerts = alerts.filter((a) => !a.acknowledged)
  const [showManualSim, setShowManualSim] = useState(false)
  const [manualVals, setManualVals] = useState({
    temperature_c: '',
    humidity_pct: '',
    solar_power_w: '',
    battery_level_pct: '',
    water_collected_liters: '',
    water_tank_liters: '',
  })

  const labels = history.slice(-20).map((r) => {
    const d = new Date(r.timestamp)
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  })

  const envChartData = {
    labels,
    datasets: [
      {
        label: 'Air Humidity (Simulated %)',
        data: history.slice(-20).map((r) => r.humidity_pct),
        borderColor: '#0284c7',
        backgroundColor: 'rgba(2, 132, 199, 0.08)',
        fill: true,
        tension: 0.35,
      },
      {
        label: 'Temperature (Simulated °C)',
        data: history.slice(-20).map((r) => r.temperature_c),
        borderColor: '#f59e0b',
        fill: false,
        tension: 0.35,
      },
    ],
  }

  const powerTankChartData = {
    labels,
    datasets: [
      {
        label: 'Solar Power (Simulated W)',
        data: history.slice(-20).map((r) => r.solar_power_w),
        borderColor: '#eab308',
        backgroundColor: 'rgba(234, 179, 8, 0.14)',
        fill: true,
        tension: 0.35,
      },
      {
        label: 'Battery (Simulated %)',
        data: history.slice(-20).map((r) => r.battery_level_pct),
        borderColor: '#10b981',
        fill: false,
        tension: 0.35,
      },
      {
        label: 'Tank Level (Simulated %)',
        data: history.slice(-20).map((r) => r.tank_level_pct),
        borderColor: '#0ea5e9',
        fill: false,
        tension: 0.35,
      },
    ],
  }

  const orderedSoil = [...soilHistory].reverse()
  const soilHistChartData = {
    labels: orderedSoil.map((r) =>
      new Date(r.analysis_timestamp).toLocaleString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
    ),
    datasets: [
      {
        label: 'AI Soil Moisture (% / Category Score)',
        data: orderedSoil.map((r) =>
          r.moisture_percentage != null
            ? r.moisture_percentage
            : CONDITION_TO_SCORE[r.predicted_condition.toUpperCase()] ?? 0,
        ),
        borderColor: '#15803d',
        backgroundColor: 'rgba(21, 128, 61, 0.16)',
        fill: true,
        tension: 0.35,
      },
    ],
  }

  const handleApplyManual = async (e: React.FormEvent) => {
    e.preventDefault()
    const payload: Record<string, number | null> = {}
    Object.entries(manualVals).forEach(([k, v]) => {
      payload[k] = v.trim() === '' ? null : Number(v)
    })
    await updateSimulatedInputs(payload)
  }

  if (!reading) {
    return (
      <div className="space-y-6">
        <AutoIrrigationDemoCard />
        <AiSoilDetectionPanel />
        <div className="card p-8 text-center">
          <p className="text-base font-bold text-slate-900">No Hardware Telemetry Available Yet</p>
          <p className="mt-1 text-sm text-slate-600">
            {latest?.data_mode === 'hardware'
              ? 'Waiting for real ESP32 telemetry on POST /api/sensors/ingest or MQTT. Sensor values are never fabricated.'
              : 'Connecting to backend simulation stream...'}
          </p>
          <Link
            to="/settings"
            className="mt-4 inline-flex rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Check Data Mode in Settings
          </Link>
        </div>
      </div>
    )
  }

  const latestAi = soilLatest?.latest
  const soilConditionLabel = latestAi?.predicted_condition || reading.soil_condition || 'Not Analyzed Yet'
  const irrigationDecision =
    latestAi?.irrigation_status ||
    reading.ai_irrigation_status ||
    (pump?.is_on ? 'SIMULATED IRRIGATION ACTIVE' : 'AWAITING SOIL IMAGE')

  return (
    <div className="space-y-6">
      {/* Header + Scenario & Manual Simulated Input Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">{t('dashTitle')}</h2>
          <p className="text-xs text-slate-500">
            Soil Moisture: <span className="font-semibold text-emerald-700">{reading.soil_moisture_source || 'AI_SOIL_IMAGE'}</span> · Environment:{' '}
            <span className="font-semibold">{reading.data_source}</span> · Dew Point: {reading.dew_point_c}°C
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {latest?.data_mode === 'simulation' && (
            <>
              <span className="flex items-center gap-1 text-xs font-semibold text-amber-800">
                <FlaskConical className="h-3.5 w-3.5" /> {t('envPreset')}
              </span>
              {[
                { id: 'normal', label: 'Normal' },
                { id: 'high_humidity_harvest', label: 'High Humidity' },
                { id: 'arid_day', label: 'Arid Heat' },
                { id: 'low_tank', label: 'Low Tank' },
                { id: 'low_battery', label: 'Low Battery' },
              ].map((sc) => (
                <button
                  key={sc.id}
                  onClick={() => applyScenario(sc.id)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                    reading.scenario === sc.id
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {sc.label}
                </button>
              ))}
              <button
                onClick={() => setShowManualSim((s) => !s)}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                {t('manualEnvBtn')}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Optional Manual Simulated Values Form (Section 7) */}
      {showManualSim && (
        <form onSubmit={handleApplyManual} className="card border-amber-200 bg-amber-50/40 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Manual Entry for Simulated Non-Soil Parameters</h3>
              <p className="text-xs text-slate-600">
                Leave blank to follow deterministic diurnal simulation. AI-derived soil moisture remains strictly separate.
              </p>
            </div>
            <button
              type="submit"
              className="rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              {t('applySimBtn')}
            </button>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-6 text-xs">
            {[
              { k: 'temperature_c', label: 'Temp (°C)', ph: String(reading.temperature_c) },
              { k: 'humidity_pct', label: 'Humidity (%)', ph: String(reading.humidity_pct) },
              { k: 'solar_power_w', label: 'Solar (W)', ph: String(reading.solar_power_w) },
              { k: 'battery_level_pct', label: 'Battery (%)', ph: String(reading.battery_level_pct) },
              { k: 'water_collected_liters', label: 'Collected (L)', ph: String(reading.water_collected_liters) },
              { k: 'water_tank_liters', label: 'Tank (L)', ph: String(reading.water_tank_liters) },
            ].map((item) => (
              <label key={item.k} className="block">
                <span className="font-semibold text-slate-700">{item.label}</span>
                <input
                  type="number"
                  step="0.1"
                  placeholder={item.ph}
                  value={manualVals[item.k as keyof typeof manualVals]}
                  onChange={(e) => setManualVals((p) => ({ ...p, [item.k]: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                />
              </label>
            ))}
          </div>
        </form>
      )}

      {/* NEW DASHBOARD SECTION: AI-Based Soil Moisture Detection */}
      <AiSoilDetectionPanel />

      {/* Automatic Irrigation Control (Demo Mode) */}
      <AutoIrrigationDemoCard />

      {/* Integrated Soil Moisture Gauge + Soil Condition Card + AI Irrigation Status */}
      <div className="grid gap-4 lg:grid-cols-3">
        <SoilMoistureGauge
          moisturePct={latestAi?.moisture_percentage ?? reading.soil_moisture_pct}
          condition={latestAi?.predicted_condition ?? reading.soil_condition}
          confidence={latestAi?.classification_confidence}
          timestamp={latestAi?.analysis_timestamp ?? reading.ai_analysis_timestamp}
        />

        <div className="card flex flex-col justify-between border-emerald-200 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t('soilCondCard')}</span>
            <Sprout className="h-4 w-4 text-emerald-700" />
          </div>
          <div className="my-2">
            <p className="text-xl font-bold text-slate-900">{soilConditionLabel}</p>
            <p className="mt-1 text-xs text-slate-600">
              Crop: <strong>{soilLatest?.thresholds?.crop_type ?? pump?.crop_type ?? 'Maize / Sweetcorn'}</strong> · Soil:{' '}
              <strong>{soilLatest?.thresholds?.soil_type ?? pump?.soil_type ?? 'Red Loam'}</strong>
            </p>
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-500">
            <span>Min {soilLatest?.thresholds?.effective_min_pct ?? 35}% · Target {soilLatest?.thresholds?.effective_target_pct ?? 62}%</span>
            <Link to="/soil-analysis" className="font-semibold text-emerald-700 hover:underline">
              Configure →
            </Link>
          </div>
        </div>

        <div className="card flex flex-col justify-between border-emerald-200 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {t('irrigStatusCard')}
            </span>
            <Power className={`h-4 w-4 ${pump?.is_on ? 'text-emerald-600' : 'text-slate-400'}`} />
          </div>
          <div className="my-2 flex items-center justify-between gap-2">
            <div>
              <p className="text-lg font-bold text-emerald-800">{irrigationDecision}</p>
              <p className="text-xs text-slate-500">
                Simulated Pump: <span className="font-semibold">{pump?.is_on ? 'ACTIVE' : 'STANDBY'}</span> ({pump?.mode?.toUpperCase()})
              </p>
            </div>
            <button
              onClick={() => togglePump(!pump?.is_on, 'Simulated toggle from Dashboard')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold text-white ${
                pump?.is_on ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-700 hover:bg-emerald-800'
              }`}
            >
              {pump?.is_on ? t('stopSim') : t('simOn')}
            </button>
          </div>
          <p className="border-t border-slate-100 pt-2 text-[11px] text-slate-500">
            {latestAi?.recommendation_detail || 'Analyze a soil image to generate crop-specific irrigation advice.'}
          </p>
        </div>
      </div>

      {/* Simulated Non-Soil Environmental Parameters (Section 7: clearly labelled simulated) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard
          label={t('metricHumidity')}
          value={reading.humidity_pct.toFixed(1)}
          unit="%"
          subtitle={`Dew point ${reading.dew_point_c}°C`}
          icon={<Waves className="h-4 w-4 text-sky-600" />}
          tone="blue"
        />
        <MetricCard
          label={t('metricTemp')}
          value={reading.temperature_c.toFixed(1)}
          unit="°C"
          subtitle={`Condenser: ${reading.condenser_temp_c}°C`}
          icon={<Thermometer className="h-4 w-4 text-amber-600" />}
          tone="amber"
        />
        <MetricCard
          label={t('metricSolar')}
          value={reading.solar_power_w.toFixed(1)}
          unit="W"
          subtitle={reading.solar_power_w > 20 ? 'Simulated PV active' : 'Low irradiance'}
          icon={<Sun className="h-4 w-4 text-amber-500" />}
          tone="amber"
        />
        <MetricCard
          label={t('metricBattery')}
          value={reading.battery_level_pct.toFixed(1)}
          unit="%"
          subtitle={reading.battery_level_pct <= 20 ? 'Low reserve warning' : 'Simulated LiFePO4'}
          icon={<BatteryCharging className="h-4 w-4 text-emerald-600" />}
          tone={reading.battery_level_pct <= 20 ? 'red' : 'green'}
        />
        <MetricCard
          label={t('metricWater')}
          value={reading.water_collected_liters.toFixed(2)}
          unit="L"
          subtitle={`Tank: ${reading.tank_level_pct.toFixed(1)}% (${reading.water_tank_liters.toFixed(1)} L)`}
          icon={<Gauge className="h-4 w-4 text-sky-700" />}
          tone={reading.tank_level_pct <= 15 ? 'red' : 'blue'}
        />
      </div>

      {/* Historical Graphs: AI Soil Moisture History (Daily/Weekly) + Environment */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">{t('aiSoilHistTitle')}</h3>
              <p className="text-xs text-slate-500">{t('aiSoilHistDesc')}</p>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs">
              {(['daily', 'weekly', 'all'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setSoilHistoryRange(r)}
                  className={`rounded-md px-2.5 py-1 font-semibold capitalize ${
                    soilHistoryRange === r ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-white'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
          {orderedSoil.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-xs text-slate-400">
              No AI soil image predictions yet. Analyze an image above to populate this chart.
            </div>
          ) : (
            <div className="h-64">
              <Line
                data={soilHistChartData}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: { legend: { position: 'bottom' } },
                  scales: { y: { min: 0, max: 100 } },
                }}
              />
            </div>
          )}
        </div>

        <div className="card p-5">
          <h3 className="text-sm font-bold text-slate-900">{t('simTrendTitle')}</h3>
          <p className="mb-3 text-xs text-slate-500">
            {t('simTrendDesc')}
          </p>
          <div className="h-64">
            <Line
              data={{
                labels,
                datasets: [...envChartData.datasets, ...powerTankChartData.datasets.slice(0, 2)],
              }}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'bottom' } },
                scales: { y: { beginAtZero: true } },
              }}
            />
          </div>
        </div>
      </div>

      {/* Active Alerts Strip */}
      <div className="card p-5">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            {t('activeAlerts')} ({activeAlerts.length})
          </h3>
          <Link to="/alerts" className="text-xs font-semibold text-emerald-700 hover:underline">
            {t('manageAlerts')}
          </Link>
        </div>
        {activeAlerts.length === 0 ? (
          <p className="mt-2 text-xs text-emerald-700">All monitored parameters and image analyses are healthy.</p>
        ) : (
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {activeAlerts.slice(0, 4).map((a) => (
              <div
                key={a.id}
                className={`rounded-lg border px-3 py-2 text-xs ${
                  a.severity === 'critical'
                    ? 'border-red-200 bg-red-50 text-red-900'
                    : a.severity === 'warning'
                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                    : 'border-sky-200 bg-sky-50 text-sky-900'
                }`}
              >
                <p className="font-bold">{a.title}</p>
                <p className="mt-0.5 opacity-90">{a.message}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
