import React, { useEffect, useState } from 'react'
import { CheckCircle2, Cpu, Database, Save } from 'lucide-react'
import { useTwin } from '@/context/TwinContext'
import type { SystemConfig } from '@/types/twin'

export const Settings: React.FC = () => {
  const { config, integrations, saveSettings } = useTwin()
  const [form, setForm] = useState<SystemConfig | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (config) setForm(config)
  }, [config])

  if (!form) return <div className="card p-6 text-sm text-slate-500">Loading settings...</div>

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    await saveSettings(form)
    setSaved(true)
    setTimeout(() => setSaved(false), 3000)
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">System & Sensor Configuration</h2>
        <p className="text-xs text-slate-500">Configure Hardware vs Simulation mode, thresholds, tank sizing, and ESP32 settings</p>
      </div>

      {saved && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Configuration saved successfully.
        </div>
      )}

      {/* Integration Status */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="card p-4 text-xs">
          <p className="flex items-center gap-1.5 font-bold text-slate-800">
            <Database className="h-4 w-4 text-amber-600" /> Firebase Database
          </p>
          <p className={`mt-1 font-semibold ${integrations?.firebase_connected ? 'text-emerald-600' : 'text-amber-700'}`}>
            {integrations?.firebase_connected
              ? 'Connected to Firebase Realtime DB'
              : 'Local JSON Store (Configure FIREBASE_CREDENTIALS_PATH in .env)'}
          </p>
        </div>
        <div className="card p-4 text-xs">
          <p className="flex items-center gap-1.5 font-bold text-slate-800">
            <Cpu className="h-4 w-4 text-sky-600" /> MQTT Broker
          </p>
          <p className={`mt-1 font-semibold ${integrations?.mqtt_connected ? 'text-emerald-600' : 'text-slate-600'}`}>
            {integrations?.mqtt_connected
              ? 'MQTT Connected'
              : 'Disabled / Optional (HTTP REST /api/sensors/ingest active)'}
          </p>
        </div>
        <div className="card p-4 text-xs">
          <p className="font-bold text-slate-800">ESP32 Ingestion Endpoint</p>
          <p className="mt-1 font-mono text-sky-700">{integrations?.http_ingestion_endpoint ?? '/api/sensors/ingest'}</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="card space-y-6 p-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block text-xs">
            <span className="font-semibold text-slate-700">Data Source Mode</span>
            <select
              value={form.data_mode}
              onChange={(e) => setForm({ ...form, data_mode: e.target.value as 'simulation' | 'hardware' })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="simulation">Simulation Mode (Demonstration & Testing)</option>
              <option value="hardware">Hardware Mode (Actual ESP32 Telemetry Only)</option>
            </select>
          </label>

          <label className="block text-xs">
            <span className="font-semibold text-slate-700">Irrigation Control Mode</span>
            <select
              value={form.irrigation_mode}
              onChange={(e) => setForm({ ...form, irrigation_mode: e.target.value as 'auto' | 'manual' })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="auto">Automatic (Moisture Thresholds)</option>
              <option value="manual">Manual Control</option>
            </select>
          </label>

          <label className="block text-xs">
            <span className="font-semibold text-slate-700">ESP32 Device ID</span>
            <input
              type="text"
              value={form.esp32_device_id}
              onChange={(e) => setForm({ ...form, esp32_device_id: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>

          <label className="block text-xs">
            <span className="font-semibold text-slate-700">Soil Moisture Min Trigger (%)</span>
            <input
              type="number"
              value={form.soil_moisture_min}
              onChange={(e) => setForm({ ...form, soil_moisture_min: Number(e.target.value) })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>

          <label className="block text-xs">
            <span className="font-semibold text-slate-700">Soil Moisture Stop Target (%)</span>
            <input
              type="number"
              value={form.soil_moisture_target}
              onChange={(e) => setForm({ ...form, soil_moisture_target: Number(e.target.value) })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>

          <label className="block text-xs">
            <span className="font-semibold text-slate-700">Low Water Warning (%)</span>
            <input
              type="number"
              value={form.low_water_threshold}
              onChange={(e) => setForm({ ...form, low_water_threshold: Number(e.target.value) })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>

          <label className="block text-xs">
            <span className="font-semibold text-slate-700">Low Battery Warning (%)</span>
            <input
              type="number"
              value={form.low_battery_threshold}
              onChange={(e) => setForm({ ...form, low_battery_threshold: Number(e.target.value) })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>

          <label className="block text-xs">
            <span className="font-semibold text-slate-700">Water Tank Capacity (L)</span>
            <input
              type="number"
              value={form.tank_capacity_liters}
              onChange={(e) => setForm({ ...form, tank_capacity_liters: Number(e.target.value) })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>

          <label className="block text-xs">
            <span className="font-semibold text-slate-700">Polling Interval (sec)</span>
            <input
              type="number"
              min={2}
              max={60}
              value={form.polling_interval_sec}
              onChange={(e) => setForm({ ...form, polling_interval_sec: Number(e.target.value) })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <Save className="h-4 w-4" /> Save Configuration
          </button>
        </div>
      </form>
    </div>
  )
}
