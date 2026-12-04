import React from 'react'
import { Droplets, Sparkles } from 'lucide-react'
import { useLanguage } from '@/context/LanguageContext'

interface SoilMoistureGaugeProps {
  moisturePct: number | null | undefined
  condition: string | null | undefined
  confidence?: number | null
  timestamp?: string | null
}

const CONDITION_VISUALS: Record<string, { label: string; color: string; bg: string; approxArc: number }> = {
  'DRY SOIL': { label: 'Dry', color: '#dc2626', bg: 'bg-red-50 text-red-700 border-red-200', approxArc: 18 },
  'MODERATELY MOIST SOIL': {
    label: 'Moderate',
    color: '#d97706',
    bg: 'bg-amber-50 text-amber-800 border-amber-200',
    approxArc: 42,
  },
  'MOIST SOIL': { label: 'Moist', color: '#16a34a', bg: 'bg-emerald-50 text-emerald-700 border-emerald-200', approxArc: 66 },
  'VERY WET SOIL': { label: 'Very Wet', color: '#0284c7', bg: 'bg-sky-50 text-sky-800 border-sky-200', approxArc: 90 },
}

export const SoilMoistureGauge: React.FC<SoilMoistureGaugeProps> = ({
  moisturePct,
  condition,
  confidence,
  timestamp,
}) => {
  const { t } = useLanguage()
  const condKey = (condition || '').toUpperCase()
  const vis = CONDITION_VISUALS[condKey]
  const hasAnalysis = Boolean(condition) || moisturePct !== null && moisturePct !== undefined

  const arcValue =
    moisturePct !== null && moisturePct !== undefined
      ? Math.max(0, Math.min(100, moisturePct))
      : vis
      ? vis.approxArc
      : 0

  const strokeColor = vis?.color ?? '#94a3b8'
  const radius = 56
  const circumference = Math.PI * radius
  const dashOffset = circumference - (arcValue / 100) * circumference

  return (
    <div className="rounded-xl border border-emerald-200 bg-gradient-to-br from-white to-emerald-50/40 p-4 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
          {t('gaugeTitle')}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
          <Sparkles className="h-3 w-3" />
          {hasAnalysis ? 'AI IMAGE' : 'NO IMAGE YET'}
        </span>
      </div>

      <div className="mt-2 flex flex-col items-center">
        <svg viewBox="0 0 140 82" className="h-24 w-40">
          <path
            d="M 14 70 A 56 56 0 0 1 126 70"
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="12"
            strokeLinecap="round"
          />
          {hasAnalysis && (
            <path
              d="M 14 70 A 56 56 0 0 1 126 70"
              fill="none"
              stroke={strokeColor}
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              style={{ transition: 'stroke-dashoffset 0.5s ease, stroke 0.3s ease' }}
            />
          )}
        </svg>

        <div className="-mt-7 text-center">
          {moisturePct !== null && moisturePct !== undefined ? (
            <p className="text-2xl font-bold text-slate-900">{moisturePct.toFixed(1)}%</p>
          ) : hasAnalysis ? (
            <p className="text-base font-bold text-slate-900">{vis?.label ?? condition}</p>
          ) : (
            <p className="text-sm font-semibold text-slate-400">{t('awaitingImg')}</p>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
          {vis ? (
            <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${vis.bg}`}>
              {condition}
            </span>
          ) : (
            <span className="flex items-center gap-1 text-[11px] text-slate-500">
              <Droplets className="h-3.5 w-3.5 text-emerald-600" />
              Upload or capture a soil photo
            </span>
          )}
          {confidence != null && (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
              {confidence.toFixed(1)}% conf
            </span>
          )}
        </div>

        {moisturePct == null && hasAnalysis && (
          <p className="mt-1 text-center text-[10px] text-amber-700">
            Category prediction only (regression % model not calibrated yet)
          </p>
        )}
        {timestamp && (
          <p className="mt-1 text-[10px] text-slate-400">
            Updated {new Date(timestamp).toLocaleString()}
          </p>
        )}
      </div>
    </div>
  )
}
