import React from 'react'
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
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTwin } from '@/context/TwinContext'
import { MetricCard } from '@/components/ui/MetricCard'

export const Dashboard: React.FC = () => {
  const { latest, reading, pump, history, alerts, applyScenario, togglePump } = useTwin()
  const activeAlerts = alerts.filter((a) => !a.acknowledged)

  const labels = history.slice(-20).map((r) => {
    const d = new Date(r.timestamp)
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  })

  const envChartData = {
    labels,
    datasets: [
      {
        label: 'Soil Moisture (%)',
        data: history.slice(-20).map((r) => r.soil_moisture_pct),
        borderColor: '#16a34a',
        backgroundColor: 'rgba(22, 163, 74, 0.14)',
        fill: true,
        tension: 0.35,
      },
      {
        label: 'Air Humidity (%)',
        data: history.slice(-20).map((r) => r.humidity_pct),
        borderColor: '#0284c7',
        backgroundColor: 'rgba(2, 132, 199, 0.08)',
        fill: false,
        tension: 0.35,
      },
      {
        label: 'Temperature (°C)',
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
        label: 'Solar Power (W)',
        data: history.slice(-20).map((r) => r.solar_power_w),
        borderColor: '#eab308',
        backgroundColor: 'rgba(234, 179, 8, 0.14)',
        fill: true,
        tension: 0.35,
      },
      {
        label: 'Battery (%)',
        data: history.slice(-20).map((r) => r.battery_level_pct),
        borderColor: '#10b981',
        fill: false,
        tension: 0.35,
      },
      {
        label: 'Tank Level (%)',
        data: history.slice(-20).map((r) => r.tank_level_pct),
        borderColor: '#0ea5e9',
        fill: false,
        tension: 0.35,
      },
    ],
  }

  if (!reading) {
    return (
      <div className="card p-8 text-center">
        <p className="text-base font-bold text-slate-900">No Sensor Readings Available Yet</p>
        <p className="mt-1 text-sm text-slate-600">
          {latest?.data_mode === 'hardware'
            ? 'Waiting for real ESP32 telemetry on POST /api/sensors/ingest or MQTT. Hardware readings are never fabricated.'
            : 'Connecting to backend simulation stream...'}
        </p>
        <Link
          to="/settings"
          className="mt-4 inline-flex rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          Check Data Mode in Settings
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header + Demo Scenario Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Real-Time Sensor Dashboard</h2>
          <p className="text-xs text-slate-500">
            Source: <span className="font-semibold">{reading.data_source}</span> · Device: {reading.device_id} · Dew Point:{' '}
            {reading.dew_point_c}°C
          </p>
        </div>

        {latest?.data_mode === 'simulation' && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1 text-xs font-semibold text-amber-800">
              <FlaskConical className="h-3.5 w-3.5" /> Test Scenario:
            </span>
            {[
              { id: 'normal', label: 'Normal' },
              { id: 'high_humidity_harvest', label: 'High Humidity' },
              { id: 'arid_day', label: 'Arid Heat' },
              { id: 'critical_dry_soil', label: 'Dry Soil' },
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
          </div>
        )}
      </div>

      {/* 8 Required Live KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Air Humidity"
          value={reading.humidity_pct.toFixed(1)}
          unit="%"
          subtitle={`Dew point ${reading.dew_point_c}°C · AWH ${reading.awh_active ? 'Condensing' : 'Standby'}`}
          icon={<Waves className="h-4 w-4 text-sky-600" />}
          tone="blue"
          pulse={reading.awh_active}
        />
        <MetricCard
          label="Temperature"
          value={reading.temperature_c.toFixed(1)}
          unit="°C"
          subtitle={`Condenser plate: ${reading.condenser_temp_c}°C`}
          icon={<Thermometer className="h-4 w-4 text-amber-600" />}
          tone="amber"
        />
        <MetricCard
          label="Soil Moisture"
          value={reading.soil_moisture_pct.toFixed(1)}
          unit="%"
          subtitle={`Threshold min ${pump?.soil_moisture_min ?? 35}% · target ${pump?.soil_moisture_target ?? 62}%`}
          icon={<Sprout className="h-4 w-4 text-emerald-600" />}
          tone={reading.soil_moisture_pct < (pump?.soil_moisture_min ?? 35) ? 'red' : 'green'}
          pulse={reading.soil_moisture_pct < (pump?.soil_moisture_min ?? 35)}
        />
        <MetricCard
          label="Solar Power Generation"
          value={reading.solar_power_w.toFixed(1)}
          unit="W"
          subtitle={reading.solar_power_w > 20 ? 'Active PV harvesting' : 'Low irradiance / night'}
          icon={<Sun className="h-4 w-4 text-amber-500" />}
          tone="amber"
          pulse={reading.solar_power_w > 40}
        />
        <MetricCard
          label="Battery Level"
          value={reading.battery_level_pct.toFixed(1)}
          unit="%"
          subtitle={reading.battery_level_pct <= 20 ? 'Low reserve warning' : 'LiFePO4 energy reserve OK'}
          icon={<BatteryCharging className="h-4 w-4 text-emerald-600" />}
          tone={reading.battery_level_pct <= 20 ? 'red' : 'green'}
        />
        <MetricCard
          label="Water Collected"
          value={reading.water_collected_liters.toFixed(2)}
          unit="L"
          subtitle={`Current rate: ${reading.awh_rate_lph.toFixed(3)} L/hr`}
          icon={<Droplets className="h-4 w-4 text-sky-600" />}
          tone="blue"
        />
        <MetricCard
          label="Water Tank Level"
          value={`${reading.tank_level_pct.toFixed(1)}%`}
          unit={`(${reading.water_tank_liters.toFixed(1)} / ${reading.tank_capacity_liters} L)`}
          subtitle={pump?.water_available ? 'Sufficient water for irrigation' : 'Below critical safety reserve'}
          icon={<Gauge className="h-4 w-4 text-sky-700" />}
          tone={reading.tank_level_pct <= 15 ? 'red' : 'blue'}
        />
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Irrigation Status</span>
            <Power className={`h-4 w-4 ${pump?.is_on ? 'text-emerald-600' : 'text-slate-400'}`} />
          </div>
          <div className="mt-2 flex items-center justify-between">
            <span className={`text-2xl font-bold ${pump?.is_on ? 'text-emerald-600' : 'text-slate-700'}`}>
              {pump?.is_on ? 'RUNNING' : 'IDLE'}
            </span>
            <button
              onClick={() => togglePump(!pump?.is_on, 'Quick toggle from Dashboard')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold text-white ${
                pump?.is_on ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {pump?.is_on ? 'Turn OFF' : 'Turn ON'}
            </button>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Mode: <span className="font-semibold uppercase">{pump?.mode}</span> · Flow {pump?.flow_rate_lpm ?? 0} L/min
          </p>
        </div>
      </div>

      {/* Live Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <h3 className="text-sm font-bold text-slate-900">Microclimate & Soil Moisture Trend</h3>
          <p className="mb-3 text-xs text-slate-500">Live air humidity, ambient temperature, and root-zone soil moisture</p>
          <div className="h-64">
            <Line
              data={envChartData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'bottom' } },
                scales: { y: { min: 0, max: 100 } },
              }}
            />
          </div>
        </div>

        <div className="card p-5">
          <h3 className="text-sm font-bold text-slate-900">Solar Power, Battery & Tank Reserve</h3>
          <p className="mb-3 text-xs text-slate-500">Off-grid energy generation vs battery SoC and harvested water level</p>
          <div className="h-64">
            <Line
              data={powerTankChartData}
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
            Active System Alerts ({activeAlerts.length})
          </h3>
          <Link to="/alerts" className="text-xs font-semibold text-sky-700 hover:underline">
            Manage All Alerts →
          </Link>
        </div>
        {activeAlerts.length === 0 ? (
          <p className="mt-2 text-xs text-emerald-700">All sensors within healthy operating thresholds.</p>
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
