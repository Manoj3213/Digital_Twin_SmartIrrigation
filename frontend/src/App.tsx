import React from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { TwinProvider } from '@/context/TwinContext'
import { AppShell } from '@/components/layout/AppShell'
import { Home } from '@/pages/Home'
import { Dashboard } from '@/pages/Dashboard'
import { DigitalTwin } from '@/pages/DigitalTwin'
import { Analytics } from '@/pages/Analytics'
import { Predictions } from '@/pages/Predictions'
import { IrrigationControl } from '@/pages/IrrigationControl'
import { Alerts } from '@/pages/Alerts'
import { Settings } from '@/pages/Settings'

export default function App() {
  return (
    <BrowserRouter>
      <TwinProvider>
        <AppShell>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/digital-twin" element={<DigitalTwin />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/predictions" element={<Predictions />} />
            <Route path="/irrigation" element={<IrrigationControl />} />
            <Route path="/alerts" element={<Alerts />} />
            <Route path="/settings" element={<Settings />} />
          </Routes>
        </AppShell>
      </TwinProvider>
    </BrowserRouter>
  )
}
