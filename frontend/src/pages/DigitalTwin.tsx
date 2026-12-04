import React, { useState } from 'react'
import { Box, Film, Layers, Upload, Columns2 } from 'lucide-react'
import { useTwin } from '@/context/TwinContext'
import { SolarAwhScene, type InspectedPart } from '@/components/twin3d/SolarAwhScene'

export const DigitalTwin: React.FC = () => {
  const { reading, pump } = useTwin()
  const [viewMode, setViewMode] = useState<'3d' | 'video' | 'split'>('3d')
  const [wireframe, setWireframe] = useState(false)
  const [selectedPart, setSelectedPart] = useState<InspectedPart | null>(null)
  const [videoUrl, setVideoUrl] = useState<string>('/videos/prototype-animation.mp4')

  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setVideoUrl(URL.createObjectURL(file))
      if (viewMode === '3d') setViewMode('split')
    }
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Interactive 3D Digital Twin & Prototype Animation</h2>
          <p className="text-xs text-slate-500">
            Click any 3D component (Solar Panel, Battery, ESP32, Peltier AWH, Tank, Pump, Soil Bed) to inspect live status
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
              <Box className="h-3.5 w-3.5" /> 3D Twin
            </button>
            <button
              onClick={() => setViewMode('video')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                viewMode === 'video' ? 'bg-sky-600 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Film className="h-3.5 w-3.5" /> Animated Video
            </button>
            <button
              onClick={() => setViewMode('split')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                viewMode === 'split' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" /> Split View
            </button>
          </div>

          {viewMode !== 'video' && (
            <button
              onClick={() => setWireframe((w) => !w)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                wireframe
                  ? 'border-sky-500 bg-sky-50 text-sky-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Layers className="h-3.5 w-3.5" /> Wireframe
            </button>
          )}

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <Upload className="h-3.5 w-3.5" /> Load Custom Video
            <input type="file" accept="video/*" onChange={handleVideoUpload} className="hidden" />
          </label>
        </div>
      </div>

      {/* Main Viewport */}
      <div className={`grid gap-4 ${viewMode === 'split' ? 'lg:grid-cols-2' : 'grid-cols-1'}`}>
        {viewMode !== 'video' && (
          <div className="card relative h-[520px] overflow-hidden p-2">
            <SolarAwhScene
              reading={reading}
              pump={pump}
              wireframe={wireframe}
              onSelectPart={(p) => setSelectedPart(p)}
            />
            {selectedPart && (
              <div className="absolute bottom-4 left-4 right-4 z-10 max-w-sm rounded-xl border border-slate-200 bg-white/95 p-4 shadow-xl backdrop-blur-xs">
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
          <div className="card flex h-[520px] flex-col overflow-hidden p-3">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800">Animated Prototype Walkthrough</span>
              <span className="text-slate-500">Replace via frontend/public/videos/prototype-animation.mp4 or Upload</span>
            </div>
            <video src={videoUrl} controls autoPlay loop muted playsInline className="h-full w-full rounded-lg bg-black object-contain" />
          </div>
        )}
      </div>
    </div>
  )
}
