import React from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { LanguageProvider } from '@/context/LanguageContext'
import { AuthProvider } from '@/context/AuthContext'
import { TwinProvider } from '@/context/TwinContext'
import { DemoIrrigationProvider } from '@/context/DemoIrrigationContext'
import { AppShell } from '@/components/layout/AppShell'
import { FarmerLoginModal } from '@/components/auth/FarmerLoginModal'
import { Home } from '@/pages/Home'
import { Dashboard } from '@/pages/Dashboard'
import { CropSuitability } from '@/pages/CropSuitability'
import { SoilAnalysis } from '@/pages/SoilAnalysis'
import { DigitalTwin } from '@/pages/DigitalTwin'
import { Analytics } from '@/pages/Analytics'
import { Predictions } from '@/pages/Predictions'
import { IrrigationControl } from '@/pages/IrrigationControl'
import { Alerts } from '@/pages/Alerts'
import { Settings } from '@/pages/Settings'

export default function App() {
  return (
    <BrowserRouter>
      <LanguageProvider>
        <AuthProvider>
          <TwinProvider>
            <DemoIrrigationProvider>
              <AppShell>
                <Routes>
                  <Route path="/" element={<Home />} />
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/crop-suitability" element={<CropSuitability />} />
                  <Route path="/soil-analysis" element={<SoilAnalysis />} />
                  <Route path="/digital-twin" element={<DigitalTwin />} />
                  <Route path="/analytics" element={<Analytics />} />
                  <Route path="/predictions" element={<Predictions />} />
                  <Route path="/irrigation" element={<IrrigationControl />} />
                  <Route path="/alerts" element={<Alerts />} />
                  <Route path="/settings" element={<Settings />} />
                </Routes>
              </AppShell>
              <FarmerLoginModal />
            </DemoIrrigationProvider>
          </TwinProvider>
        </AuthProvider>
      </LanguageProvider>
    </BrowserRouter>
  )
}
