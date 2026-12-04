import React, { useState } from 'react'
import { Mic, MicOff, Volume2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useLanguage } from '@/context/LanguageContext'
import { useTwin } from '@/context/TwinContext'

export const VoiceAssistant: React.FC = () => {
  const navigate = useNavigate()
  const { lang, speechLang, t } = useLanguage()
  const { reading, pump, togglePump } = useTwin()
  const [listening, setListening] = useState(false)
  const [lastSpoken, setLastSpoken] = useState<string | null>(null)

  const speakText = (text: string) => {
    setLastSpoken(text)
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
      const utter = new SpeechSynthesisUtterance(text)
      utter.lang = speechLang
      utter.rate = 0.96
      window.speechSynthesis.speak(utter)
    }
  }

  const speakCurrentStatus = () => {
    if (!reading) {
      speakText('System telemetry is currently unavailable.')
      return
    }
    const soilText =
      reading.soil_moisture_pct != null
        ? `${reading.soil_moisture_pct}% (${reading.soil_condition || ''})`
        : reading.soil_condition || 'not analyzed yet'

    const msgByLang: Record<string, string> = {
      en: `Temperature ${reading.temperature_c} degrees, humidity ${reading.humidity_pct} percent, water tank ${reading.tank_level_pct} percent, soil moisture ${soilText}, and irrigation pump is ${pump?.is_on ? 'ON' : 'OFF'}.`,
      te: `ఉష్ణోగ్రత ${reading.temperature_c} డిగ్రీలు, గాలి తేమ ${reading.humidity_pct} శాతం, నీటి ట్యాంక్ ${reading.tank_level_pct} శాతం, నేల తేమ ${soilText}, పంప్ ${pump?.is_on ? 'ఆన్‌లో ఉంది' : 'ఆఫ్‌లో ఉంది'}.`,
      hi: `तापमान ${reading.temperature_c} डिग्री, हवा में नमी ${reading.humidity_pct} प्रतिशत, पानी की टंकी ${reading.tank_level_pct} प्रतिशत, मिट्टी की नमी ${soilText}, और पंप ${pump?.is_on ? 'चालू है' : 'बंद है'}.`,
      ta: `வெப்பநிலை ${reading.temperature_c} டிகிரி, ஈரப்பதம் ${reading.humidity_pct} சதவீதம், நீர் தொட்டி ${reading.tank_level_pct} சதவீதம், மண் ஈரம் ${soilText}, பம்ப் ${pump?.is_on ? 'இயங்குகிறது' : 'நிறுத்தப்பட்டுள்ளது'}.`,
      kn: `ತಾಪಮಾನ ${reading.temperature_c} ಡಿಗ್ರಿ, ಗಾಳಿಯ ತೇವಾಂಶ ${reading.humidity_pct} ಪ್ರತಿಶತ, ನೀರಿನ ಟ್ಯಾಂಕ್ ${reading.tank_level_pct} ಪ್ರತಿಶತ, ಮಣ್ಣಿನ ತೇವಾಂಶ ${soilText}, ಮತ್ತು ಪಂಪ್ ${pump?.is_on ? 'ಆನ್ ಆಗಿದೆ' : 'ಆಫ್ ಆಗಿದೆ'}.`,
      ml: `താപനില ${reading.temperature_c} ഡിഗ്രി, വായു ഈർപ്പം ${reading.humidity_pct} ശതമാനം, വാട്ടർ ടാങ്ക് ${reading.tank_level_pct} ശതമാനം, മണ്ണിന്റെ ഈർപ്പം ${soilText}, പമ്പ് ${pump?.is_on ? 'ഓൺ ആണ്' : 'ഓഫ് ആണ്'}.`,
      mr: `तापमान ${reading.temperature_c} अंश, हवेतील आर्द्रता ${reading.humidity_pct} टक्के, पाण्याची टाकी ${reading.tank_level_pct} टक्के, मातीचा ओलावा ${soilText}, आणि पंप ${pump?.is_on ? 'सुरू आहे' : 'बंद आहे'}.`,
    }
    speakText(msgByLang[lang] || msgByLang.en)
  }

  const handleListenCommand = () => {
    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SpeechRec) {
      speakText('Voice recognition is not supported in this browser. Use Speak Status or Chrome/Edge.')
      return
    }

    const rec = new SpeechRec()
    rec.lang = speechLang
    rec.interimResults = false
    rec.maxAlternatives = 1
    setListening(true)

    rec.onresult = async (event: any) => {
      const transcript = String(event.results?.[0]?.[0]?.transcript || '').toLowerCase()
      setListening(false)

      if (transcript.includes('dashboard') || transcript.includes('డ్యాష్') || transcript.includes('ಡ್ಯಾಶ್') || transcript.includes('ഡാഷ്') || transcript.includes('डॅश')) {
        navigate('/dashboard')
        speakText('Opening dashboard')
      } else if (transcript.includes('crop') || transcript.includes('map') || transcript.includes('పంట') || transcript.includes('फसल') || transcript.includes('ಬೆಳೆ') || transcript.includes('വിള') || transcript.includes('पीक')) {
        navigate('/crop-suitability')
        speakText('Opening crop suitability map')
      } else if (transcript.includes('soil') || transcript.includes('image') || transcript.includes('నేల') || transcript.includes('मिट्टी') || transcript.includes('ಮಣ್ಣು') || transcript.includes('മണ്ണ്') || transcript.includes('माती')) {
        navigate('/soil-analysis')
        speakText('Opening AI soil image analysis')
      } else if (transcript.includes('3d') || transcript.includes('twin')) {
        navigate('/digital-twin')
        speakText('Opening 3D digital twin')
      } else if (transcript.includes('turn on') || transcript.includes('start pump') || transcript.includes('start irrigation') || transcript.includes('on pump')) {
        const res = await togglePump(true, 'Voice command: start irrigation')
        speakText(res.ok ? 'Irrigation pump started' : res.error || 'Safety interlock prevented pump start')
      } else if (transcript.includes('turn off') || transcript.includes('stop pump') || transcript.includes('stop irrigation') || transcript.includes('off pump')) {
        await togglePump(false, 'Voice command: stop irrigation')
        speakText('Irrigation pump stopped')
      } else if (transcript.includes('status') || transcript.includes('weather') || transcript.includes('read')) {
        speakCurrentStatus()
      } else {
        speakText(`Heard: "${transcript}". Say "read status", "open crop suitability", "open soil analysis", "turn on pump", or "turn off pump".`)
      }
    }

    rec.onerror = () => {
      setListening(false)
      speakText('Microphone permission denied or voice unavailable.')
    }
    rec.onend = () => setListening(false)
    rec.start()
  }

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={speakCurrentStatus}
        title={lastSpoken || t('speakStatus')}
        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
      >
        <Volume2 className="h-3.5 w-3.5" />
        <span className="hidden xl:inline">{t('speakStatus')}</span>
      </button>
      <button
        type="button"
        onClick={handleListenCommand}
        title={t('voiceTitle')}
        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
          listening
            ? 'animate-pulse border-red-400 bg-red-600 text-white'
            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
        }`}
      >
        {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5 text-emerald-700" />}
        <span className="hidden xl:inline">{listening ? t('listening') : t('listenCmd')}</span>
      </button>
    </div>
  )
}
