import React from 'react'
import { NavLink } from 'react-router-dom'
import clsx from 'clsx'
import {
  Home,
  LayoutDashboard,
  Box,
  BarChart3,
  BrainCircuit,
  Droplets,
  Bell,
  Settings,
  X,
  Sun,
  ScanLine,
  MapPinned,
} from 'lucide-react'
import { useTwin } from '@/context/TwinContext'
import { useLanguage } from '@/context/LanguageContext'

const navItems = [
  { to: '/', icon: Home, key: 'navHome' },
  { to: '/dashboard', icon: LayoutDashboard, key: 'navDashboard' },
  { to: '/crop-suitability', icon: MapPinned, key: 'navCropSuitability' },
  { to: '/soil-analysis', icon: ScanLine, key: 'navSoilAnalysis' },
  { to: '/digital-twin', icon: Box, key: 'navDigitalTwin' },
  { to: '/analytics', icon: BarChart3, key: 'navAnalytics' },
  { to: '/predictions', icon: BrainCircuit, key: 'navPredictions' },
  { to: '/irrigation', icon: Droplets, key: 'navIrrigation' },
  { to: '/alerts', icon: Bell, key: 'navAlerts' },
  { to: '/settings', icon: Settings, key: 'navSettings' },
]

interface SidebarProps {
  open: boolean
  onClose: () => void
}

export const Sidebar: React.FC<SidebarProps> = ({ open, onClose }) => {
  const { unackAlerts } = useTwin()
  const { t } = useLanguage()

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-xs lg:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={clsx(
          'fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-emerald-900/20 bg-gradient-to-b from-emerald-950 via-slate-900 to-sky-950 text-slate-100 transition-transform duration-200 lg:static lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-sky-500 text-white shadow-md">
              <Sun className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold leading-tight text-white">{t('brandTitle')}</p>
              <p className="text-[11px] text-emerald-300/80">{t('brandSubtitle')}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {navItems.map(({ to, icon: Icon, key }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={onClose}
              className={({ isActive }) =>
                clsx(
                  'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-gradient-to-r from-emerald-600 to-sky-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white',
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="flex-1">{t(key)}</span>
              {to === '/digital-twin' && (
                <span className="rounded bg-sky-500/25 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                  3D
                </span>
              )}
              {to === '/alerts' && unackAlerts > 0 && (
                <span className="rounded-full bg-red-500 px-2 py-0.5 text-[10px] font-bold text-white">
                  {unackAlerts}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-white/10 px-4 py-3 text-xs text-slate-400">
          <p className="font-medium text-emerald-300">{t('sidebarTagline')}</p>
          <p className="mt-0.5">{t('sidebarFeatures')}</p>
        </div>
      </aside>
    </>
  )
}
