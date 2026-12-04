import React, { useState } from 'react'
import { AlertTriangle, Bell, Check, Trash2 } from 'lucide-react'
import { twinApi } from '@/api/client'
import { useTwin } from '@/context/TwinContext'
import { useLanguage } from '@/context/LanguageContext'

export const Alerts: React.FC = () => {
  const { alerts, ackAlert, refreshAll } = useTwin()
  const { t } = useLanguage()
  const [filter, setFilter] = useState<'all' | 'active' | 'critical'>('all')

  const filtered = alerts.filter((a) => {
    if (filter === 'active') return !a.acknowledged
    if (filter === 'critical') return a.severity === 'critical'
    return true
  })

  const clearAck = async () => {
    await twinApi.clearAcknowledgedAlerts()
    await refreshAll(false)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">{t('alertsTitle')}</h2>
          <p className="text-xs text-slate-500">{t('alertsDesc')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'active', 'critical'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold capitalize ${
                filter === f
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {f}
            </button>
          ))}
          <button
            onClick={clearAck}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            <Trash2 className="h-3.5 w-3.5" /> {t('clearAckBtn')}
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="card p-8 text-center">
            <Bell className="mx-auto h-8 w-8 text-emerald-500" />
            <p className="mt-2 text-sm font-semibold text-slate-800">{t('noMatchingAlerts')}</p>
            <p className="text-xs text-slate-500">All monitored parameters are within safe thresholds.</p>
          </div>
        ) : (
          filtered.map((a) => (
            <div
              key={a.id}
              className={`card flex flex-wrap items-center justify-between gap-4 border-l-4 p-4 ${
                a.acknowledged
                  ? 'border-l-slate-300 opacity-70'
                  : a.severity === 'critical'
                  ? 'border-l-red-600'
                  : a.severity === 'warning'
                  ? 'border-l-amber-500'
                  : 'border-l-sky-500'
              }`}
            >
              <div className="flex items-start gap-3">
                <AlertTriangle
                  className={`mt-0.5 h-5 w-5 shrink-0 ${
                    a.severity === 'critical'
                      ? 'text-red-600'
                      : a.severity === 'warning'
                      ? 'text-amber-500'
                      : 'text-sky-600'
                  }`}
                />
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold text-slate-900">{a.title}</h4>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                      {a.severity}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">{a.message}</p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Triggered: {new Date(a.created_at).toLocaleString()}
                  </p>
                </div>
              </div>

              {!a.acknowledged ? (
                <button
                  onClick={() => ackAlert(a.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Check className="h-3.5 w-3.5" /> {t('ackBtn')}
                </button>
              ) : (
                <span className="text-xs font-medium text-slate-400">Acknowledged</span>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  )
}
