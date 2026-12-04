import React from 'react'
import { Menu, RefreshCw, Droplets, Zap, Globe, UserCheck, LogOut, ShieldCheck } from 'lucide-react'
import { useTwin } from '@/context/TwinContext'
import { useLanguage } from '@/context/LanguageContext'
import { useAuth } from '@/context/AuthContext'
import { LANGUAGES, type LangCode } from '@/i18n/translations'
import { VoiceAssistant } from '@/components/voice/VoiceAssistant'

interface HeaderProps {
  onMenuClick: () => void
}

export const Header: React.FC<HeaderProps> = ({ onMenuClick }) => {
  const { latest, reading, pump, refreshAll } = useTwin()
  const { lang, setLang, t } = useLanguage()
  const { farmer, setLoginOpen, logout } = useAuth()

  return (
    <header className="sticky top-0 z-20 flex min-h-16 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-4 py-2 backdrop-blur-xs lg:px-6">
      <div className="flex items-center gap-3">
        <button
          onClick={onMenuClick}
          className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-sm font-bold text-slate-900 sm:text-base">{t('appTitle')}</h1>
          <p className="hidden text-xs text-slate-500 sm:block">{t('appSubtitle')}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {reading && (
          <div className="hidden items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs xl:flex">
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

        {/* Voice Command & TTS Assistant */}
        <VoiceAssistant />

        {/* Language Selector */}
        <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs">
          <Globe className="h-3.5 w-3.5 text-emerald-700" />
          <select
            aria-label="Select Language"
            value={lang}
            onChange={(e) => setLang(e.target.value as LangCode)}
            className="bg-transparent font-semibold text-slate-700 focus:outline-none"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.code === 'en' ? l.label : `${l.label} (${l.englishName})`}
              </option>
            ))}
          </select>
        </div>

        {/* Farmer OTP Login / Session */}
        {farmer ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-900">
            <UserCheck className="h-3.5 w-3.5 text-emerald-700" />
            <span className="hidden sm:inline">{farmer.name}</span>
            <button
              onClick={logout}
              title={t('logout')}
              className="rounded p-0.5 text-emerald-700 hover:bg-emerald-200/60"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <button
            onClick={() => setLoginOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t('farmerLogin')}</span>
          </button>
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
        </button>
      </div>
    </header>
  )
}
