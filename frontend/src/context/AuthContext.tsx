import React, { createContext, useContext, useEffect, useState } from 'react'
import { api } from '@/api/client'

export interface FarmerUser {
  mobile: string
  name: string
}

interface AuthContextValue {
  farmer: FarmerUser | null
  loginOpen: boolean
  setLoginOpen: (open: boolean) => void
  setAuthenticatedFarmer: (token: string, farmer: FarmerUser) => void
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [farmer, setFarmer] = useState<FarmerUser | null>(null)
  const [loginOpen, setLoginOpen] = useState(false)

  useEffect(() => {
    const token = localStorage.getItem('farmer_token')
    if (!token) return
    api
      .get('/api/auth/session', { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => {
        if (res.data?.authenticated && res.data?.farmer) {
          setFarmer(res.data.farmer)
        } else {
          localStorage.removeItem('farmer_token')
        }
      })
      .catch(() => {})
  }, [])

  const setAuthenticatedFarmer = (token: string, user: FarmerUser) => {
    localStorage.setItem('farmer_token', token)
    setFarmer(user)
    setLoginOpen(false)
  }

  const logout = () => {
    localStorage.removeItem('farmer_token')
    setFarmer(null)
  }

  return (
    <AuthContext.Provider value={{ farmer, loginOpen, setLoginOpen, setAuthenticatedFarmer, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
