import React, { useEffect, useRef, useState } from 'react'
import {
  Camera,
  Upload,
  Sparkles,
  Trash2,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  SwitchCamera,
  Image as ImageIcon,
} from 'lucide-react'
import { twinApi } from '@/api/client'
import { useTwin } from '@/context/TwinContext'
import { useLanguage } from '@/context/LanguageContext'
import type { SoilPredictResponse } from '@/types/twin'

const ALLOWED_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp'])
const ALLOWED_EXT = /\.(jpg|jpeg|png|webp)$/i
const MAX_SIZE_BYTES = 10 * 1024 * 1024

export const AiSoilDetectionPanel: React.FC = () => {
  const { soilLatest, refreshAll } = useTwin()
  const { t } = useLanguage()

  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment')
  const [analyzing, setAnalyzing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<SoilPredictResponse | null>(null)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    setCameraOpen(false)
  }

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop())
      }
    }
  }, [])

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const startCamera = async (mode: 'environment' | 'user' = facingMode) => {
    setError(null)
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError('Camera API is unavailable in this browser or requires HTTPS / localhost.')
      return
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: mode }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })
      streamRef.current = stream
      setCameraOpen(true)
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          videoRef.current.play().catch(() => {})
        }
      }, 40)
    } catch (err: any) {
      const name = err?.name || ''
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setError('Camera permission was denied. Please allow camera access in your browser settings or upload a soil image.')
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setError('No camera device was detected on this system.')
      } else {
        setError(`Unable to access camera: ${err?.message || 'Unknown error'}`)
      }
      stopCamera()
    }
  }

  const captureFromCamera = () => {
    if (!videoRef.current) return
    const video = videoRef.current
    const w = video.videoWidth || 640
    const h = video.videoHeight || 480
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(video, 0, 0, w, h)
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError('Failed to capture image frame from camera.')
          return
        }
        const file = new File([blob], `camera_soil_${Date.now()}.jpg`, { type: 'image/jpeg' })
        if (previewUrl) URL.revokeObjectURL(previewUrl)
        setSelectedFile(file)
        setPreviewUrl(URL.createObjectURL(file))
        setResult(null)
        setError(null)
        stopCamera()
      },
      'image/jpeg',
      0.92,
    )
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    if (!ALLOWED_MIME.has(file.type.toLowerCase()) && !ALLOWED_EXT.test(file.name)) {
      setError('Invalid image format. Please select a JPG, JPEG, PNG, or WEBP soil image.')
      return
    }
    if (file.size > MAX_SIZE_BYTES) {
      setError('Image exceeds the 10 MB limit. Please choose a smaller soil photograph.')
      return
    }

    stopCamera()
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setSelectedFile(file)
    setPreviewUrl(URL.createObjectURL(file))
    setResult(null)
    setError(null)
  }

  const handleRemoveImage = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setSelectedFile(null)
    setPreviewUrl(null)
    setResult(null)
    setError(null)
  }

  const handleAnalyze = async () => {
    if (!selectedFile) {
      setError('No image selected. Please upload a soil image or capture one with the camera.')
      return
    }
    setAnalyzing(true)
    setError(null)
    try {
      const res = await twinApi.predictSoilImage(selectedFile)
      setResult(res)
      await refreshAll(false)
    } catch (err: any) {
      const apiErr = err?.response?.data?.error
      if (apiErr) {
        setError(apiErr)
      } else if (err?.code === 'ERR_NETWORK') {
        setError('Backend unavailable. Start the Flask server to run AI soil image analysis.')
      } else {
        setError('AI soil analysis failed. Please try again with a clear soil photograph.')
      }
      await refreshAll(false)
    } finally {
      setAnalyzing(false)
    }
  }

  const modelAvailable = soilLatest?.model_status?.model_available ?? true
  const calibratedReg = soilLatest?.model_status?.calibrated_regression_available ?? false
  const latestSaved = result?.analysis ?? soilLatest?.latest ?? null

  return (
    <section className="card overflow-hidden border-emerald-200">
      <div className="card-header flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-emerald-900 to-emerald-700 text-white">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold">
            <Sparkles className="h-4 w-4 text-emerald-300" />
            {t('aiDetectTitle')}
          </h3>
          <p className="mt-0.5 text-xs text-emerald-100/90">
            {t('aiDetectDesc')}
          </p>
        </div>

        <span
          className={`rounded-full px-3 py-1 text-[11px] font-bold ${
            modelAvailable ? 'bg-emerald-500/30 text-emerald-100' : 'bg-amber-400/25 text-amber-100'
          }`}
        >
          {modelAvailable
            ? calibratedReg
              ? 'AI Classifier + Calibrated % Ready'
              : 'AI Classifier Ready (Category Mode)'
            : 'Model Not Trained Yet (Supply Dataset)'}
        </span>
      </div>

      <div className="card-body space-y-4">
        {!modelAvailable && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-bold">AI Model Not Trained Yet (`backend/soil_model.keras` missing)</p>
              <p className="mt-0.5">
                No genuine agricultural soil dataset has been supplied yet. Place labelled soil images in{' '}
                <code className="rounded bg-amber-100 px-1">dataset/train|validation|test</code> (or{' '}
                <code className="rounded bg-amber-100 px-1">dataset/moisture_labels.csv</code>) and run{' '}
                <code className="rounded bg-amber-100 px-1">python backend/train_model.py</code>. Random predictions are
                never generated.
              </p>
            </div>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Left: Upload & Camera Controls + Preview */}
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <Upload className="h-4 w-4" />
                {t('uploadSoilBtn')}
              </button>

              {!cameraOpen ? (
                <button
                  type="button"
                  onClick={() => startCamera(facingMode)}
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                >
                  <Camera className="h-4 w-4" />
                  {t('openCamBtn')}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={captureFromCamera}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <Camera className="h-4 w-4" />
                    {t('captureBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = facingMode === 'environment' ? 'user' : 'environment'
                      setFacingMode(next)
                      startCamera(next)
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <SwitchCamera className="h-4 w-4" />
                    {t('flipCamBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    {t('closeCamBtn')}
                  </button>
                </>
              )}

              {selectedFile && !cameraOpen && (
                <>
                  <button
                    type="button"
                    onClick={() => startCamera(facingMode)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {t('retakeBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {t('removeImgBtn')}
                  </button>
                </>
              )}
            </div>

            {/* Preview Box */}
            <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-emerald-200 bg-emerald-50/30">
              {cameraOpen ? (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                />
              ) : previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Selected soil preview"
                  className="h-full w-full object-contain bg-slate-950/5"
                />
              ) : (
                <div className="px-4 text-center text-slate-400">
                  <ImageIcon className="mx-auto h-10 w-10 text-emerald-300" />
                  <p className="mt-2 text-xs font-medium text-slate-600">
                    No soil image selected yet
                  </p>
                  <p className="mt-0.5 text-[11px]">Supports JPG, JPEG, PNG, WEBP up to 10 MB</p>
                </div>
              )}

              {analyzing && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-emerald-950/70 text-white backdrop-blur-xs">
                  <Loader2 className="h-8 w-8 animate-spin text-emerald-300" />
                  <p className="mt-2 text-xs font-semibold">Running 224×224 MobileNetV2 Soil Analysis...</p>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!selectedFile || analyzing || cameraOpen}
              onClick={handleAnalyze}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-700 to-emerald-600 py-2.5 text-sm font-bold text-white shadow-sm transition hover:from-emerald-800 hover:to-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {analyzing ? t('analyzingSoilBtn') : t('analyzeSoilBtn')}
            </button>
          </div>

          {/* Right: Prediction Output */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div>
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900">
                  {result ? 'Latest AI Analysis Result' : 'Last Recorded Soil Analysis'}
                </h4>
                {latestSaved && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Saved to SQLite
                  </span>
                )}
              </div>

              {!latestSaved ? (
                <div className="mt-8 text-center text-xs text-slate-500">
                  <p className="font-semibold text-slate-700">No soil image analyzed yet.</p>
                  <p className="mt-1">
                    Upload or capture a soil image and click <strong>Analyze Soil Using AI</strong> to update the
                    Digital Twin dashboard.
                  </p>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <p className="text-[11px] font-semibold text-slate-500">Soil Moisture</p>
                      <p className="mt-0.5 text-xl font-bold text-emerald-700">
                        {latestSaved.moisture_percentage != null
                          ? `${latestSaved.moisture_percentage.toFixed(1)}%`
                          : 'Category Only'}
                      </p>
                      {latestSaved.moisture_percentage == null && (
                        <p className="text-[10px] text-amber-700">No calibrated % regressor</p>
                      )}
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <p className="text-[11px] font-semibold text-slate-500">Soil Condition</p>
                      <p className="mt-0.5 text-sm font-bold text-slate-900">{latestSaved.predicted_condition}</p>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <p className="text-[11px] font-semibold text-slate-500">AI Classification Confidence</p>
                      <p className="mt-0.5 text-xl font-bold text-slate-900">
                        {latestSaved.classification_confidence.toFixed(1)}%
                      </p>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <p className="text-[11px] font-semibold text-slate-500">Irrigation Status (Simulated)</p>
                      <p
                        className={`mt-0.5 text-sm font-bold ${
                          latestSaved.irrigation_status.includes('REQUIRED')
                            ? 'text-red-600'
                            : latestSaved.irrigation_status.includes('STOP')
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {latestSaved.irrigation_status}
                      </p>
                    </div>
                  </div>

                  {latestSaved.recommendation_detail && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-950">
                      {latestSaved.recommendation_detail}
                    </div>
                  )}

                  {result?.class_probabilities && (
                    <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-3">
                      <p className="text-[11px] font-semibold text-slate-600">Class Probabilities</p>
                      {Object.entries(result.class_probabilities).map(([cls, pct]) => (
                        <div key={cls} className="flex items-center gap-2 text-[11px]">
                          <span className="w-40 truncate font-medium text-slate-700">{cls}</span>
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-emerald-600"
                              style={{ width: `${Math.min(100, pct)}%` }}
                            />
                          </div>
                          <span className="w-10 text-right font-semibold text-slate-700">{pct.toFixed(1)}%</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {latestSaved && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5 text-[11px] text-slate-500">
                <span>File: {latestSaved.image_filename}</span>
                <span>{new Date(latestSaved.analysis_timestamp).toLocaleString()}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
