import React from 'react'
import { Link } from 'react-router-dom'
import { useLanguage } from '@/context/LanguageContext'
import {
  Sun,
  Droplets,
  Cpu,
  BrainCircuit,
  Box,
  ArrowRight,
  ShieldCheck,
  Leaf,
  CloudRain,
  Activity,
} from 'lucide-react'

const workflowSteps = [
  {
    step: '01',
    title: 'Solar Energy Harvesting',
    desc: 'PV panel charges the battery bank and powers the Peltier atmospheric condenser & ESP32 node.',
    icon: Sun,
    color: 'text-amber-600 bg-amber-50 border-amber-200',
  },
  {
    step: '02',
    title: 'Atmospheric Water Generation',
    desc: 'Humid air cools below dew point on the Peltier condenser fins; condensed water drains into the storage tank.',
    icon: CloudRain,
    color: 'text-sky-600 bg-sky-50 border-sky-200',
  },
  {
    step: '03',
    title: 'ESP32 IoT & Firebase Sync',
    desc: 'DHT22, soil moisture, PV/battery, and ultrasonic tank sensors stream via HTTP/MQTT to Flask & Firebase.',
    icon: Cpu,
    color: 'text-emerald-600 bg-emerald-50 border-emerald-200',
  },
  {
    step: '04',
    title: 'Scikit-learn AI & 3D Digital Twin',
    desc: 'ML models forecast condensation yield & soil decay while the Three.js twin mirrors every hardware state.',
    icon: BrainCircuit,
    color: 'text-indigo-600 bg-indigo-50 border-indigo-200',
  },
  {
    step: '05',
    title: 'Safe Automated Irrigation',
    desc: 'Pump irrigates crops only when soil moisture is below threshold AND tank water + battery reserves are safe.',
    icon: Droplets,
    color: 'text-teal-600 bg-teal-50 border-teal-200',
  },
]

export const Home: React.FC = () => {
  const { t } = useLanguage()
  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="overflow-hidden rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-900 via-emerald-800 to-sky-900 p-6 text-white shadow-md lg:p-8">
        <div className="grid items-center gap-8 lg:grid-cols-2">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-emerald-200">
              <Leaf className="h-3.5 w-3.5" />
              {t('heroBadge')}
            </span>
            <h2 className="mt-3 text-2xl font-bold leading-tight sm:text-3xl">
              {t('heroTitle')}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-emerald-100/90">
              {t('heroDesc')}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-400"
              >
                {t('openDashboard')}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/digital-twin"
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20"
              >
                <Box className="h-4 w-4" />
                {t('launchTwin')}
              </Link>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-white/20 bg-slate-950/70 shadow-lg">
            <video
              src="/videos/prototype-animation.mp4"
              controls
              muted
              playsInline
              preload="metadata"
              className="aspect-video w-full object-cover"
            />
            <div className="flex items-center justify-between bg-slate-950/90 px-3 py-2 text-xs text-slate-300">
              <span>{t('prototypeVideoTitle')}</span>
              <Link to="/digital-twin" className="font-semibold text-sky-300 hover:underline">
                {t('interactive3dLink')}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Objectives & Benefits */}
      <section className="grid gap-4 md:grid-cols-3">
        <div className="card p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
            <CloudRain className="h-5 w-5" />
          </div>
          <h3 className="mt-3 font-bold text-slate-900">{t('ben1Title')}</h3>
          <p className="mt-1.5 text-sm text-slate-600">
            {t('ben1Desc')}
          </p>
        </div>

        <div className="card p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <Activity className="h-5 w-5" />
          </div>
          <h3 className="mt-3 font-bold text-slate-900">{t('ben2Title')}</h3>
          <p className="mt-1.5 text-sm text-slate-600">
            {t('ben2Desc')}
          </p>
        </div>

        <div className="card p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h3 className="mt-3 font-bold text-slate-900">{t('ben3Title')}</h3>
          <p className="mt-1.5 text-sm text-slate-600">
            {t('ben3Desc')}
          </p>
        </div>
      </section>

      {/* Workflow */}
      <section className="card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold text-slate-900">{t('workflowTitle')}</h3>
            <p className="text-xs text-slate-500">
              {t('workflowDesc')}
            </p>
          </div>
          <Link to="/predictions" className="text-xs font-semibold text-emerald-700 hover:underline">
            {t('viewForecast')}
          </Link>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {workflowSteps.map((item) => {
            const Icon = item.icon
            return (
              <div key={item.step} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-400">STEP {item.step}</span>
                  <div className={`rounded-lg border p-2 ${item.color}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                </div>
                <h4 className="mt-3 text-sm font-bold text-slate-900">{item.title}</h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.desc}</p>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
