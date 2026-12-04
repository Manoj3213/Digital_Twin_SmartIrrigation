import React, { useState } from 'react'
import { Sidebar } from './Sidebar'
import { Header } from './Header'
import { DataModeBanner } from '@/components/ui/DataModeBanner'

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false)

  return (
    <div className="flex h-screen overflow-hidden bg-[#f4f9f6]">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Header onMenuClick={() => setSidebarOpen(true)} />
        <main className="flex-1 overflow-y-auto p-4 lg:p-6">
          <DataModeBanner />
          {children}
        </main>
      </div>
    </div>
  )
}
