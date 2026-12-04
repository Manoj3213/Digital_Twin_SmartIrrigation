import clsx from 'clsx'
import React from 'react'

interface MetricCardProps {
  label: string
  value: string | number
  unit?: string
  subtitle?: string
  icon?: React.ReactNode
  tone?: 'green' | 'blue' | 'amber' | 'red' | 'slate'
  pulse?: boolean
}

const toneClasses: Record<NonNullable<MetricCardProps['tone']>, string> = {
  green: 'border-emerald-200 bg-gradient-to-br from-white to-emerald-50/60 text-emerald-700',
  blue: 'border-sky-200 bg-gradient-to-br from-white to-sky-50/60 text-sky-700',
  amber: 'border-amber-200 bg-gradient-to-br from-white to-amber-50/60 text-amber-700',
  red: 'border-red-200 bg-gradient-to-br from-white to-red-50/60 text-red-700',
  slate: 'border-slate-200 bg-white text-slate-800',
}

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  unit,
  subtitle,
  icon,
  tone = 'slate',
  pulse = false,
}) => {
  return (
    <div className={clsx('rounded-xl border p-4 shadow-xs transition-all', toneClasses[tone])}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</span>
        {icon && (
          <div className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-white/80 shadow-2xs">
            {icon}
            {pulse && (
              <span className="absolute -right-0.5 -top-0.5 flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
              </span>
            )}
          </div>
        )}
      </div>
      <div className="mt-2 flex items-baseline gap-1.5">
        <span className="text-2xl font-bold tracking-tight">{value}</span>
        {unit && <span className="text-sm font-medium text-slate-500">{unit}</span>}
      </div>
      {subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}
    </div>
  )
}
