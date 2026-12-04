import React, { useState } from 'react'
import { Box, Film, Layers, Upload, Columns2, Tag, GitCommitHorizontal, Power, Sliders } from 'lucide-react'
import { useTwin } from '@/context/TwinContext'
import { useLanguage } from '@/context/LanguageContext'
import { SolarAwhScene, type CameraPreset, type InspectedPart } from '@/components/twin3d/SolarAwhScene'

const WORKFLOW_STEPS = [
  'Sunlight',
  'Solar Panels',
  'Charge Controller & Battery',
  'Atmospheric Air Intake',
  'Air Filtration & Cooling Condenser',
  'Moisture Conversion',
  'Water Collection Tank',
  'Water Filter',
  'Motor-Driven Pump',
  'Pipeline Distribution',
  'Smart Drip Irrigation',
  'Agricultural Plants',
]

export const DigitalTwin: React.FC = () => {
  const { reading, pump, togglePump, switchIrrigationMode, applyScenario } = useTwin()
  const { t } = useLanguage()
  const [viewMode, setViewMode] = useState<'3d' | 'video' | 'split'>('3d')
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview')
  const [cameraPresetTick, setCameraPresetTick] = useState(0)
  const [wireframe, setWireframe] = useState(false)
  const [showLabels, setShowLabels] = useState(true)
  const [showWorkflowArrows, setShowWorkflowArrows] = useState(true)
  const [selectedPart, setSelectedPart] = useState<InspectedPart | null>(null)
  const [videoUrl, setVideoUrl] = useState<string>('/videos/prototype-animation.mp4')
  const [pumpMsg, setPumpMsg] = useState<string | null>(null)

  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setVideoUrl(URL.createObjectURL(file))
      if (viewMode === '3d') setViewMode('split')
    }
  }

  const handleQuickPump = async () => {
    setPumpMsg(null)
    const res = await togglePump(!pump?.is_on, 'Toggled from 3D Digital Twin simulator')
    if (!res.ok && res.error) setPumpMsg(res.error)
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">{t('twinPageTitle')}</h2>
          <p className="text-xs text-slate-500">
            {t('twinPageDesc')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            <button
              onClick={() => setViewMode('3d')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                viewMode === '3d' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Box className="h-3.5 w-3.5" /> {t('btn3dTwin')}
            </button>
            <button
              onClick={() => setViewMode('video')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                viewMode === 'video' ? 'bg-sky-600 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Film className="h-3.5 w-3.5" /> {t('btnAnimVideo')}
            </button>
            <button
              onClick={() => setViewMode('split')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                viewMode === 'split' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" /> {t('btnSplitView')}
            </button>
          </div>

          {viewMode !== 'video' && (
            <>
              <button
                onClick={() => setShowLabels((s) => !s)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                  showLabels
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Tag className="h-3.5 w-3.5" /> {t('btnLabels')}
              </button>
              <button
                onClick={() => setShowWorkflowArrows((s) => !s)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                  showWorkflowArrows
                    ? 'border-sky-500 bg-sky-50 text-sky-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <GitCommitHorizontal className="h-3.5 w-3.5" /> {t('btnFlowArrows')}
              </button>
              <button
                onClick={() => setWireframe((w) => !w)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                  wireframe
                    ? 'border-sky-500 bg-sky-50 text-sky-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Layers className="h-3.5 w-3.5" /> {t('btnWireframe')}
              </button>
            </>
          )}

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <Upload className="h-3.5 w-3.5" /> {t('btnLoadVideo')}
            <input type="file" accept="video/*" onChange={handleVideoUpload} className="hidden" />
          </label>
        </div>
      </div>

      {/* Interactive Camera Presets + Pump / Automation Simulator Controls */}
      {viewMode !== 'video' && (
        <div className="card flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-slate-600">{t('cameraViewLabel')}</span>
            {[
              { id: 'overview', label: t('camOverview') },
              { id: 'solar', label: t('camSolar') },
              { id: 'awg', label: t('camAwg') },
              { id: 'tank_pump', label: t('camTankPump') },
              { id: 'field', label: t('camField') },
            ].map((cam) => (
              <button
                key={cam.id}
                onClick={() => {
                  setCameraPreset(cam.id as CameraPreset)
                  setCameraPresetTick((n) => n + 1)
                }}
                className={`rounded-lg border px-2.5 py-1 font-semibold transition ${
                  cameraPreset === cam.id
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {cam.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => switchIrrigationMode(pump?.mode === 'auto' ? 'manual' : 'auto')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Sliders className="h-3.5 w-3.5 text-sky-600" />
              Mode: {(pump?.mode ?? 'auto').toUpperCase()}
            </button>
            <button
              onClick={handleQuickPump}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 font-bold text-white ${
                pump?.is_on ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              <Power className="h-3.5 w-3.5" />
              {pump?.is_on ? t('stopIrrig') : t('simIrrigOn')}
            </button>
            <button
              onClick={() => applyScenario(reading?.scenario === 'low_tank' ? 'normal' : 'low_tank')}
              className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 font-semibold text-amber-800 hover:bg-amber-100"
            >
              {reading?.scenario === 'low_tank' ? t('restoreTank') : t('testLowTank')}
            </button>
          </div>
        </div>
      )}

      {pumpMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-medium text-red-800">
          {pumpMsg}
        </div>
      )}

      {/* Main Viewport */}
      <div className={`grid gap-4 ${viewMode === 'split' ? 'lg:grid-cols-2' : 'grid-cols-1'}`}>
        {viewMode !== 'video' && (
          <div className="card relative h-[560px] overflow-hidden p-2">
            <SolarAwhScene
              reading={reading}
              pump={pump}
              wireframe={wireframe}
              showLabels={showLabels}
              showWorkflowArrows={showWorkflowArrows}
              cameraPreset={cameraPreset}
              cameraPresetTick={cameraPresetTick}
              onSelectPart={(p) => setSelectedPart(p)}
            />

            {/* Live IoT Monitoring HUD Overlay inside 3D Twin */}
            {reading && (
              <div className="pointer-events-none absolute left-4 top-4 z-20 grid grid-cols-2 gap-x-4 gap-y-1 rounded-xl border border-white/20 bg-slate-950/85 px-3.5 py-2.5 text-[11px] text-white shadow-lg backdrop-blur-xs sm:grid-cols-4">
                <div>
                  <span className="text-slate-400">Soil (AI):</span>{' '}
                  <strong className="text-emerald-300">
                    {reading.soil_moisture_pct != null ? `${reading.soil_moisture_pct}%` : reading.soil_condition || 'Awaiting'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400">Temp / RH:</span>{' '}
                  <strong className="text-amber-200">{reading.temperature_c}°C / {reading.humidity_pct}%</strong>
                </div>
                <div>
                  <span className="text-slate-400">Tank / Bat:</span>{' '}
                  <strong className="text-sky-300">{reading.tank_level_pct}% / {reading.battery_level_pct}%</strong>
                </div>
                <div>
                  <span className="text-slate-400">Pump / Irrig:</span>{' '}
                  <strong className={pump?.is_on ? 'text-emerald-400' : 'text-slate-300'}>
                    {pump?.is_on ? 'ON / ACTIVE' : 'OFF / IDLE'}
                  </strong>
                </div>
              </div>
            )}

            {selectedPart && (
              <div className="absolute bottom-4 left-4 right-4 z-20 max-w-sm rounded-xl border border-slate-200 bg-white/95 p-4 shadow-xl backdrop-blur-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">{selectedPart.title}</h4>
                    <p className="text-xs font-semibold text-emerald-700">{selectedPart.status}</p>
                  </div>
                  <button
                    onClick={() => setSelectedPart(null)}
                    className="rounded px-2 py-0.5 text-xs text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    ✕
                  </button>
                </div>
                <p className="mt-1.5 text-xs text-slate-600">{selectedPart.description}</p>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  {selectedPart.metrics.map((m) => (
                    <div key={m.label} className="rounded-lg bg-slate-50 px-2.5 py-1.5">
                      <p className="text-[10px] text-slate-500">{m.label}</p>
                      <p className="text-xs font-bold text-slate-900">{m.value}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {viewMode !== '3d' && (
          <div className="card flex h-[560px] flex-col overflow-hidden p-3">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800">Animated Prototype Walkthrough</span>
              <span className="text-slate-500">Replace via frontend/public/videos/prototype-animation.mp4 or Upload</span>
            </div>
            <video src={videoUrl} controls autoPlay loop muted playsInline className="h-full w-full rounded-lg bg-black object-contain" />
          </div>
        )}
      </div>

      {/* Complete 12-Step System Workflow Strip */}
      <div className="card p-4">
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
          {t('completeWorkflowTitle')}
        </p>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {WORKFLOW_STEPS.map((step, i) => (
            <React.Fragment key={step}>
              <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 font-semibold text-emerald-900">
                {step}
              </span>
              {i < WORKFLOW_STEPS.length - 1 && <span className="font-bold text-sky-600">→</span>}
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  )
}
