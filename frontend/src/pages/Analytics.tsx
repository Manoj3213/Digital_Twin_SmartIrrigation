import React, { useEffect, useState } from 'react'
import { Bar, Line } from 'react-chartjs-2'
import { Download, FileSpreadsheet, RefreshCw } from 'lucide-react'
import { twinApi } from '@/api/client'
import { useLanguage } from '@/context/LanguageContext'
import type { SensorReading } from '@/types/twin'

interface SummaryMetrics {
  avg_temperature_c: number
  avg_humidity_pct: number
  avg_soil_moisture_pct: number
  min_soil_moisture_pct: number
  avg_solar_power_w: number
  peak_solar_power_w: number
  avg_battery_pct: number
  latest_water_collected_l: number
  latest_tank_level_pct: number
}

export const Analytics: React.FC = () => {
  const { t } = useLanguage()
  const [readings, setReadings] = useState<SensorReading[]>([])
  const [summary, setSummary] = useState<SummaryMetrics | null>(null)
  const [loading, setLoading] = useState(true)

  const load = async () => {
    setLoading(true)
    try {
      const res = await twinApi.getAnalyticsSummary(100)
      setReadings(res.readings || [])
      setSummary(res.summary || null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const labels = readings.slice(-30).map((r) => new Date(r.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">{t('analyticsTitle')}</h2>
          <p className="text-xs text-slate-500">{t('analyticsDesc')}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={load}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> {t('refreshBtn')}
          </button>
          <a
            href={twinApi.exportCsvUrl}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Download className="h-3.5 w-3.5" /> {t('exportCsvBtn')}
          </a>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="card p-4">
            <p className="text-xs font-semibold text-slate-500">Avg Temperature / Humidity</p>
            <p className="mt-1 text-xl font-bold text-slate-900">
              {summary.avg_temperature_c}°C · {summary.avg_humidity_pct}%
            </p>
          </div>
          <div className="card p-4">
            <p className="text-xs font-semibold text-slate-500">Soil Moisture (Avg / Min)</p>
            <p className="mt-1 text-xl font-bold text-emerald-700">
              {summary.avg_soil_moisture_pct != null ? `${summary.avg_soil_moisture_pct}%` : 'N/A'} /{' '}
              {summary.min_soil_moisture_pct != null ? `${summary.min_soil_moisture_pct}%` : 'N/A'}
            </p>
          </div>
          <div className="card p-4">
            <p className="text-xs font-semibold text-slate-500">Solar Power (Avg / Peak)</p>
            <p className="mt-1 text-xl font-bold text-amber-600">
              {summary.avg_solar_power_w} W / {summary.peak_solar_power_w} W
            </p>
          </div>
          <div className="card p-4">
            <p className="text-xs font-semibold text-slate-500">Cumulative Water Harvested</p>
            <p className="mt-1 text-xl font-bold text-sky-700">
              {summary.latest_water_collected_l} L (Tank {summary.latest_tank_level_pct}%)
            </p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="card p-8 text-center text-sm text-slate-500">Loading historical reports...</div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="card p-5">
            <h3 className="mb-3 text-sm font-bold text-slate-900">{t('awhYieldChart')}</h3>
            <div className="h-64">
              <Bar
                data={{
                  labels,
                  datasets: [
                    {
                      label: 'AWH Yield (L/hr)',
                      data: readings.slice(-30).map((r) => r.awh_rate_lph),
                      backgroundColor: 'rgba(14, 165, 233, 0.65)',
                      borderRadius: 6,
                    },
                  ],
                }}
                options={{ responsive: true, maintainAspectRatio: false }}
              />
            </div>
          </div>

          <div className="card p-5">
            <h3 className="mb-3 text-sm font-bold text-slate-900">{t('soilTankChart')}</h3>
            <div className="h-64">
              <Line
                data={{
                  labels,
                  datasets: [
                    {
                      label: 'Soil Moisture (%)',
                      data: readings.slice(-30).map((r) => r.soil_moisture_pct),
                      borderColor: '#16a34a',
                      tension: 0.3,
                    },
                    {
                      label: 'Tank Level (%)',
                      data: readings.slice(-30).map((r) => r.tank_level_pct),
                      borderColor: '#0284c7',
                      tension: 0.3,
                    },
                  ],
                }}
                options={{ responsive: true, maintainAspectRatio: false }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Recent Sensor Log Table */}
      <div className="card overflow-hidden">
        <div className="card-header flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            {t('recentLogTitle')}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Time</th>
                <th className="px-4 py-2.5">Source</th>
                <th className="px-4 py-2.5">Temp</th>
                <th className="px-4 py-2.5">Humidity</th>
                <th className="px-4 py-2.5">Soil</th>
                <th className="px-4 py-2.5">Solar</th>
                <th className="px-4 py-2.5">Battery</th>
                <th className="px-4 py-2.5">Tank</th>
                <th className="px-4 py-2.5">Pump</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {readings
                .slice(-12)
                .reverse()
                .map((r, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2 text-slate-600">{new Date(r.timestamp).toLocaleTimeString()}</td>
                    <td className="px-4 py-2">
                      <span className={r.is_hardware_data ? 'badge-hardware' : 'badge-simulation'}>
                        {r.data_source}
                      </span>
                    </td>
                    <td className="px-4 py-2">{r.temperature_c}°C</td>
                    <td className="px-4 py-2">{r.humidity_pct}%</td>
                    <td className="px-4 py-2 font-semibold text-emerald-700">
                      {r.soil_moisture_pct != null ? `${r.soil_moisture_pct}%` : r.soil_condition || 'Not analyzed'}
                    </td>
                    <td className="px-4 py-2">{r.solar_power_w} W</td>
                    <td className="px-4 py-2">{r.battery_level_pct}%</td>
                    <td className="px-4 py-2">{r.tank_level_pct}%</td>
                    <td className="px-4 py-2 font-semibold">{r.pump_on ? 'ON' : 'OFF'}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
