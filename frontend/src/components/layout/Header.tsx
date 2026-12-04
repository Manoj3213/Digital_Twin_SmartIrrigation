import React from 'react'
import { Menu, RefreshCw, Droplets, Zap } from 'lucide-react'
import { useTwin } from '@/context/TwinContext'

interface HeaderProps {
  onMenuClick: () => void
}

export const Header: React.FC<HeaderProps> = ({ onMenuClick }) => {
  const { latest, reading, pump, refreshAll } = useTwin()

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs lg:px-6">
      <div className="flex items-center gap-3">
        <button
          onClick={onMenuClick}
          className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-sm font-bold text-slate-900 sm:text-base">
            Solar-Powered Atmospheric Water Harvesting Digital Twin
          </h1>
          <p className="hidden text-xs text-slate-500 sm:block">
            Real-time IoT Telemetry · AI Condensation Forecasting · Automated Precision Irrigation
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        {reading && (
          <div className="hidden items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs md:flex">
            <span className="flex items-center gap-1 font-medium text-amber-700">
              <Zap className="h-3.5 w-3.5" />
              {reading.solar_power_w.toFixed(0)} W
            </span>
            <span className="text-slate-300">|</span>
            <span className="flex items-center gap-1 font-medium text-sky-700">
              <Droplets className="h-3.5 w-3.5" />
              Tank {reading.tank_level_pct.toFixed(0)}%
            </span>
            <span className="text-slate-300">|</span>
            <span className={`font-semibold ${pump?.is_on ? 'text-emerald-600' : 'text-slate-500'}`}>
              Pump: {pump?.is_on ? 'ON' : 'OFF'}
            </span>
          </div>
        )}

        <span className={latest?.data_mode === 'hardware' ? 'badge-hardware' : 'badge-simulation'}>
          <span
            className={`h-2 w-2 rounded-full ${
              latest?.data_mode === 'hardware'
                ? latest.hardware_online
                  ? 'animate-pulse bg-emerald-500'
                  : 'bg-amber-500'
                : 'bg-amber-500'
            }`}
          />
          {latest?.data_mode === 'hardware' ? 'HARDWARE' : 'SIMULATION'}
        </span>

        <button
          onClick={() => refreshAll(latest?.data_mode !== 'hardware')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          title="Refresh telemetry"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Sync</span>
        </button>
      </div>
    </header>
  )
}
