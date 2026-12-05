import React, { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Line } from 'react-chartjs-2'
import { MapPin, CloudRain, Upload, Sprout, Loader2, FlaskConical, CheckCircle2 } from 'lucide-react'
import { api, fetchOpenMeteoDirect } from '@/api/client'
import { useLanguage } from '@/context/LanguageContext'

interface WeatherData {
  source: string
  notice?: string
  latitude: number
  longitude: number
  current?: {
    temperature_c: number
    humidity_pct: number
    rain_mm: number
    satellite_surface_soil_moisture_m3m3: number | null
  }
  historical_30d?: {
    dates: string[]
    temp_mean_c: number[]
    humidity_mean_pct: number[]
    precipitation_mm: number[]
    avg_temp_c: number
    avg_humidity_pct: number
    total_rainfall_mm: number
  }
  error?: string
}

interface CropRec {
  crop: string
  suitability_score: number
  water_need: string
  notes: string
  reasons: string[]
  warnings: string[]
}

const PRESET_LOCATIONS = [
  { name: 'Anantapur (AP Semi-Arid)', lat: 14.6819, lon: 77.6006 },
  { name: 'Guntur (AP Coastal)', lat: 16.3067, lon: 80.4365 },
  { name: 'Kurnool (AP Dryland)', lat: 15.8281, lon: 78.0373 },
  { name: 'Coimbatore (TN)', lat: 11.0168, lon: 76.9558 },
]

export const CropSuitability: React.FC = () => {
  const { t } = useLanguage()
  const [coords, setCoords] = useState({ lat: 14.6819, lon: 77.6006 })
  const [weather, setWeather] = useState<WeatherData | null>(null)
  const [weatherLoading, setWeatherLoading] = useState(false)

  const [imageFile, setImageFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [chem, setChem] = useState({
    soil_o2_pct: 0,
    nitrogen_mg_kg: 0,
    phosphorus_mg_kg: 0,
    potassium_mg_kg: 0,
    ph: 0,
  })
  const [estimatingImage, setEstimatingImage] = useState(false)
  const [chemSourceNote, setChemSourceNote] = useState<string | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [analysis, setAnalysis] = useState<{
    visual_analysis: any
    chemical_properties_used?: any
    recommended_crops: CropRec[]
  } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const mapDivRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const markerRef = useRef<L.CircleMarker | null>(null)

  // Initialize Leaflet Map once
  useEffect(() => {
    if (!mapDivRef.current || mapRef.current) return
    const map = L.map(mapDivRef.current).setView([coords.lat, coords.lon], 7)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map)

    const marker = L.circleMarker([coords.lat, coords.lon], {
      radius: 9,
      color: '#15803d',
      fillColor: '#22c55e',
      fillOpacity: 0.85,
      weight: 3,
    }).addTo(map)

    map.on('click', (ev: L.LeafletMouseEvent) => {
      const next = { lat: Number(ev.latlng.lat.toFixed(4)), lon: Number(ev.latlng.lng.toFixed(4)) }
      setCoords(next)
      marker.setLatLng([next.lat, next.lon])
    })

    mapRef.current = map
    markerRef.current = marker

    return () => {
      map.remove()
      mapRef.current = null
    }
  }, [])

  // Fetch weather via backend (cached Open-Meteo -> NASA POWER -> baseline), falling back to browser-direct Open-Meteo if backend fell back to baseline
  useEffect(() => {
    let cancelled = false
    if (markerRef.current && mapRef.current) {
      markerRef.current.setLatLng([coords.lat, coords.lon])
      mapRef.current.panTo([coords.lat, coords.lon])
    }
    setWeatherLoading(true)
    api
      .get<WeatherData>(`/api/crop-suitability/weather?lat=${coords.lat}&lon=${coords.lon}`)
      .then(async (res) => {
        if (cancelled) return
        const data = res.data
        if (data.source === 'CLIMATE_BASELINE_FALLBACK' || data.error) {
          try {
            const direct = await fetchOpenMeteoDirect(coords.lat, coords.lon)
            if (!cancelled) setWeather(direct)
            return
          } catch {
            // keep baseline payload if browser also offline
          }
        }
        setWeather(data)
      })
      .catch(async (err) => {
        try {
          const direct = await fetchOpenMeteoDirect(coords.lat, coords.lon)
          if (!cancelled) setWeather(direct)
        } catch {
          if (!cancelled) {
            setWeather({
              source: 'UNAVAILABLE',
              latitude: coords.lat,
              longitude: coords.lon,
              error: err?.response?.data?.error || 'Live weather unavailable right now. Enter soil/climate values below.',
            })
          }
        }
      })
      .finally(() => {
        if (!cancelled) setWeatherLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [coords.lat, coords.lon])

  const handleImageUpload = async (file: File) => {
    setImageFile(file)
    setPreviewUrl(URL.createObjectURL(file))
    setEstimatingImage(true)
    setError(null)
    try {
      const form = new FormData()
      form.append('image', file)
      const res = await api.post('/api/crop-suitability/estimate-from-image', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      const est = res.data?.estimated_chemical_properties
      if (est) {
        setChem({
          soil_o2_pct: est.soil_o2_pct ?? 0,
          nitrogen_mg_kg: est.nitrogen_mg_kg ?? 0,
          phosphorus_mg_kg: est.phosphorus_mg_kg ?? 0,
          potassium_mg_kg: est.potassium_mg_kg ?? 0,
          ph: est.ph ?? 0,
        })
        setChemSourceNote(
          `Auto-predicted from uploaded image (${res.data?.visual_analysis?.visual_sample_type || 'Visual CV estimate'} — editable)`,
        )
      }
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Could not extract chemical predictions from the uploaded image.')
    } finally {
      setEstimatingImage(false)
    }
  }

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault()
    setAnalyzing(true)
    setError(null)
    try {
      const form = new FormData()
      if (imageFile) form.append('image', imageFile)
      form.append('avg_temp_c', String(weather?.historical_30d?.avg_temp_c ?? 29.5))
      form.append('total_rainfall_mm', String(weather?.historical_30d?.total_rainfall_mm ?? 45.0))
      form.append('soil_o2_pct', String(chem.soil_o2_pct))
      form.append('nitrogen_mg_kg', String(chem.nitrogen_mg_kg))
      form.append('phosphorus_mg_kg', String(chem.phosphorus_mg_kg))
      form.append('potassium_mg_kg', String(chem.potassium_mg_kg))
      form.append('ph', String(chem.ph))

      const res = await api.post('/api/crop-suitability/analyze', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setAnalysis(res.data)
      if (res.data?.chemical_properties_used && res.data.chemical_properties_used.source === 'AI_IMAGE_VISUAL_ESTIMATE') {
        const u = res.data.chemical_properties_used
        setChem({
          soil_o2_pct: u.soil_o2_pct ?? 0,
          nitrogen_mg_kg: u.nitrogen_mg_kg ?? 0,
          phosphorus_mg_kg: u.phosphorus_mg_kg ?? 0,
          potassium_mg_kg: u.potassium_mg_kg ?? 0,
          ph: u.ph ?? 0,
        })
      }
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Crop suitability analysis failed.')
    } finally {
      setAnalyzing(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">{t('cropSuitTitle')}</h2>
        <p className="text-xs text-slate-500">
          {t('cropSuitDesc')}
        </p>
      </div>

      {/* Step 1: Map & Historical Weather */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <MapPin className="h-4 w-4 text-emerald-700" />
              {t('selectFarmLoc')} ({coords.lat}, {coords.lon})
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_LOCATIONS.map((loc) => (
                <button
                  key={loc.name}
                  type="button"
                  onClick={() => setCoords({ lat: loc.lat, lon: loc.lon })}
                  className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  {loc.name}
                </button>
              ))}
            </div>
          </div>
          <div ref={mapDivRef} className="h-72 w-full rounded-xl border border-slate-200" />
          <p className="mt-2 text-[11px] text-slate-500">
            Click anywhere on the map to move the plot pin and fetch real weather history from Open-Meteo.
          </p>
        </div>

        <div className="card p-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <CloudRain className="h-4 w-4 text-sky-600" />
              {t('histWeatherTitle')}
            </h3>
            {weatherLoading && <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />}
          </div>

          {weather?.error ? (
            <div className="break-words rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              {weather.error}
            </div>
          ) : weather?.historical_30d ? (
            <>
              {weather.notice && (
                <div className="mb-2 break-words rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-900">
                  {weather.notice}
                </div>
              )}
              <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs">
                <div className="rounded-lg bg-sky-50 p-2.5">
                  <p className="text-[10px] text-slate-500">{t('currAirHumidity')}</p>
                  <p className="text-base font-bold text-sky-800">{weather.current?.humidity_pct ?? '--'}%</p>
                </div>
                <div className="rounded-lg bg-amber-50 p-2.5">
                  <p className="text-[10px] text-slate-500">{t('avgTemp30d')}</p>
                  <p className="text-base font-bold text-amber-800">{weather.historical_30d.avg_temp_c}°C</p>
                </div>
                <div className="rounded-lg bg-emerald-50 p-2.5">
                  <p className="text-[10px] text-slate-500">{t('totalRain30d')}</p>
                  <p className="text-base font-bold text-emerald-800">{weather.historical_30d.total_rainfall_mm} mm</p>
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <p className="text-[10px] text-slate-500">{t('surfaceSoilMoist')}</p>
                  <p className="text-base font-bold text-slate-800">
                    {weather.current?.satellite_surface_soil_moisture_m3m3 != null
                      ? `${(weather.current.satellite_surface_soil_moisture_m3m3 * 100).toFixed(0)}%`
                      : 'N/A'}
                  </p>
                </div>
              </div>
              <div className="h-52">
                <Line
                  data={{
                    labels: weather.historical_30d.dates.map((d) => d.slice(5)),
                    datasets: [
                      {
                        label: 'Precipitation (mm)',
                        data: weather.historical_30d.precipitation_mm,
                        borderColor: '#0284c7',
                        backgroundColor: 'rgba(2, 132, 199, 0.15)',
                        fill: true,
                      },
                      {
                        label: 'Mean Temp (°C)',
                        data: weather.historical_30d.temp_mean_c,
                        borderColor: '#f59e0b',
                      },
                    ],
                  }}
                  options={{ responsive: true, maintainAspectRatio: false }}
                />
              </div>
            </>
          ) : (
            <p className="py-12 text-center text-xs text-slate-400">Loading weather data...</p>
          )}
        </div>
      </div>

      {/* Step 2: Soil/Plant Image + Chemical Properties Form */}
      <form onSubmit={handleAnalyze} className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <FlaskConical className="h-4 w-4 text-emerald-700" />
            {t('chemFormTitle')}
          </h3>
          <button
            type="submit"
            disabled={analyzing}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sprout className="h-4 w-4" />}
            {t('analyzeCropsBtn')}
          </button>
        </div>

        {error && (
          <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{error}</div>
        )}

        <div className="mt-4 grid gap-5 lg:grid-cols-2">
          <div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100">
              <Upload className="h-4 w-4" />
              {t('uploadPlantSoilBtn')}
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (f) handleImageUpload(f)
                }}
              />
            </label>
            {imageFile && (
              <button
                type="button"
                onClick={() => {
                  setImageFile(null)
                  setPreviewUrl(null)
                  setChem({ soil_o2_pct: 0, nitrogen_mg_kg: 0, phosphorus_mg_kg: 0, potassium_mg_kg: 0, ph: 0 })
                  setChemSourceNote(null)
                }}
                className="ml-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Reset (0)
              </button>
            )}
            <div className="mt-3 flex h-40 items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50">
              {previewUrl ? (
                <img src={previewUrl} alt="Soil or plant sample" className="h-full w-full object-contain" />
              ) : (
                <span className="text-xs text-slate-400">Optional: upload a soil or crop leaf photo for visual inspection</span>
              )}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-slate-500">
                Upload a soil or crop image to auto-predict optical proxy values below, or enter your soil-test card measurements:
              </p>
              {estimatingImage && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                  <Loader2 className="h-3 w-3 animate-spin" /> Predicting O₂, N, P, K & pH...
                </span>
              )}
              {chemSourceNote && !estimatingImage && (
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                  {chemSourceNote}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 text-xs">
              {[
                { k: 'soil_o2_pct', label: 'Soil O₂ Content (%)', step: '0.5', min: '0' },
                { k: 'phosphorus_mg_kg', label: 'Phosphorus P (mg/kg)', step: '1', min: '0' },
                { k: 'nitrogen_mg_kg', label: 'Nitrogen N (mg/kg)', step: '1', min: '0' },
                { k: 'potassium_mg_kg', label: 'Potassium K (mg/kg)', step: '1', min: '0' },
                { k: 'ph', label: 'Soil pH', step: '0.1', min: '0' },
              ].map((f) => (
                <label key={f.k} className="block">
                  <span className="font-semibold text-slate-700">{f.label}</span>
                  <input
                    type="number"
                    min={f.min}
                    step={f.step}
                    value={chem[f.k as keyof typeof chem]}
                    onChange={(e) =>
                      setChem((p) => ({
                        ...p,
                        [f.k]: e.target.value === '' ? 0 : Number(e.target.value),
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      </form>

      {/* Step 3: Results */}
      {analysis && (
        <div className="space-y-4">
          {analysis.visual_analysis && (
            <div className="card border-emerald-200 bg-emerald-50/40 p-4 text-xs">
              <p className="font-bold text-slate-900">
                Visual Image Assessment: {analysis.visual_analysis.visual_sample_type} —{' '}
                {analysis.visual_analysis.visual_assessment}
              </p>
              <div className="mt-2 flex flex-wrap gap-3 text-slate-700">
                <span>Surface Darkness Index: <strong>{analysis.visual_analysis.surface_darkness_index}</strong></span>
                <span>Chlorophyll Greenness Index: <strong>{analysis.visual_analysis.chlorophyll_greenness_index}</strong></span>
                <span>Texture Roughness: <strong>{analysis.visual_analysis.texture_roughness}</strong></span>
              </div>
              {analysis.chemical_properties_used && (
                <div className="mt-2 flex flex-wrap gap-3 text-emerald-900">
                  <span>Predicted/Used Soil O₂: <strong>{analysis.chemical_properties_used.soil_o2_pct}%</strong></span>
                  <span>N: <strong>{analysis.chemical_properties_used.nitrogen_mg_kg} mg/kg</strong></span>
                  <span>P: <strong>{analysis.chemical_properties_used.phosphorus_mg_kg} mg/kg</strong></span>
                  <span>K: <strong>{analysis.chemical_properties_used.potassium_mg_kg} mg/kg</strong></span>
                  <span>pH: <strong>{analysis.chemical_properties_used.ph}</strong></span>
                </div>
              )}
              <p className="mt-1.5 text-[11px] text-slate-500">{analysis.visual_analysis.disclaimer}</p>
            </div>
          )}

          <div className="card p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
              {t('recCropsTitle')}
            </h3>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {analysis.recommended_crops.map((rec) => (
                <div key={rec.crop} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">{rec.crop}</h4>
                      <p className="text-[11px] text-slate-500">Water Need: {rec.water_need}</p>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                        rec.suitability_score >= 75
                          ? 'bg-emerald-100 text-emerald-800'
                          : rec.suitability_score >= 55
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {rec.suitability_score}% Match
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-600">{rec.notes}</p>
                  {rec.warnings.length > 0 && (
                    <p className="mt-1.5 text-[11px] text-amber-700">Note: {rec.warnings.join(' · ')}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
