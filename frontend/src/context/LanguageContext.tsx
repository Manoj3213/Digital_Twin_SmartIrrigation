import React, { createContext, useContext, useState } from 'react'
import { LANGUAGES, TRANSLATIONS, type LangCode } from '@/i18n/translations'

interface LanguageContextValue {
  lang: LangCode
  setLang: (code: LangCode) => void
  t: (key: string) => string
  speechLang: string
}

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined)

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<LangCode>(() => {
    const saved = localStorage.getItem('twin_lang') as LangCode | null
    const valid = saved && TRANSLATIONS[saved] ? saved : 'en'
    if (typeof document !== 'undefined') document.documentElement.lang = valid
    return valid
  })

  const setLang = (code: LangCode) => {
    setLangState(code)
    localStorage.setItem('twin_lang', code)
    if (typeof document !== 'undefined') document.documentElement.lang = code
  }

  const t = (key: string) => TRANSLATIONS[lang]?.[key] ?? TRANSLATIONS.en[key] ?? key
  const speechLang = LANGUAGES.find((l) => l.code === lang)?.speechLang ?? 'en-IN'

  return (
    <LanguageContext.Provider value={{ lang, setLang, t, speechLang }}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  const ctx = useContext(LanguageContext)
  if (!ctx) throw new Error('useLanguage must be used inside LanguageProvider')
  return ctx
}
