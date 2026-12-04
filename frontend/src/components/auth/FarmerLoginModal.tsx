import React, { useState } from 'react'
import { KeyRound, Phone, ShieldCheck, X } from 'lucide-react'
import { api } from '@/api/client'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'

export const FarmerLoginModal: React.FC = () => {
  const { loginOpen, setLoginOpen, setAuthenticatedFarmer } = useAuth()
  const { t } = useLanguage()
  const [name, setName] = useState('')
  const [mobile, setMobile] = useState('')
  const [otp, setOtp] = useState('')
  const [step, setStep] = useState<'phone' | 'otp'>('phone')
  const [demoOtp, setDemoOtp] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!loginOpen) return null

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await api.post('/api/auth/request-otp', { mobile, name })
      setDemoOtp(res.data?.demo_otp || null)
      setStep('otp')
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Failed to send OTP.')
    } finally {
      setBusy(false)
    }
  }

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await api.post('/api/auth/verify-otp', { mobile, otp })
      setAuthenticatedFarmer(res.data.token, res.data.farmer)
      setStep('phone')
      setOtp('')
      setDemoOtp(null)
    } catch (err: any) {
      setError(err?.response?.data?.error || 'OTP verification failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-emerald-200 bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">{t('loginTitle')}</h3>
              <p className="text-xs text-slate-500">{t('loginSubtitle')}</p>
            </div>
          </div>
          <button
            onClick={() => setLoginOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            {error}
          </div>
        )}

        {step === 'phone' ? (
          <form onSubmit={handleRequestOtp} className="mt-4 space-y-3">
            <label className="block text-xs">
              <span className="font-semibold text-slate-700">{t('farmerName')}</span>
              <input
                type="text"
                placeholder="e.g. Ramesh Kumar"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs">
              <span className="font-semibold text-slate-700">{t('mobileNumber')}</span>
              <div className="relative mt-1">
                <Phone className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="tel"
                  required
                  placeholder="10-digit mobile (e.g. 9876543210)"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm"
                />
              </div>
            </label>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-emerald-700 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {busy ? t('generatingOtp') : t('sendOtp')}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="mt-4 space-y-3">
            {demoOtp && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <strong>Local Demo OTP (no SMS gateway configured):</strong>{' '}
                <span className="font-mono text-sm font-bold">{demoOtp}</span>
              </div>
            )}
            <label className="block text-xs">
              <span className="font-semibold text-slate-700">{t('enterOtp')} {mobile}</span>
              <div className="relative mt-1">
                <KeyRound className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  required
                  maxLength={6}
                  placeholder="123456"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 font-mono text-sm tracking-widest"
                />
              </div>
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setStep('phone')}
                className="flex-1 rounded-xl border border-slate-200 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {t('changeNumber')}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex-1 rounded-xl bg-emerald-700 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
              >
                {busy ? t('verifying') : t('verifyLogin')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
