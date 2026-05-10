import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  authExpiredEvent,
  clearStoredAuthToken,
  fetchSession,
  getStoredAuthToken,
  loginToDashboard,
  setStoredAuthToken,
} from '../services/gateApi'

type AuthStatus = 'checking' | 'authenticated' | 'unauthenticated'

interface AuthContextValue {
  status: AuthStatus
  username: string | null
  login: (username: string, password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<AuthStatus>('checking')
  const [username, setUsername] = useState<string | null>(null)

  const resetAuthState = () => {
    clearStoredAuthToken()
    setUsername(null)
    setStatus('unauthenticated')
    queryClient.clear()
  }

  useEffect(() => {
    const token = getStoredAuthToken()
    if (!token) {
      setStatus('unauthenticated')
      return
    }

    let isActive = true

    fetchSession()
      .then((session) => {
        if (!isActive) {
          return
        }

        setUsername(session.user.username)
        setStatus('authenticated')
      })
      .catch(() => {
        if (!isActive) {
          return
        }

        resetAuthState()
      })

    return () => {
      isActive = false
    }
  }, [])

  useEffect(() => {
    const handleAuthExpired = () => {
      resetAuthState()
    }

    window.addEventListener(authExpiredEvent, handleAuthExpired)

    return () => {
      window.removeEventListener(authExpiredEvent, handleAuthExpired)
    }
  }, [])

  const login = async (usernameInput: string, password: string) => {
    console.log('🔐 Frontend login attempt for:', usernameInput)
    const response = await loginToDashboard(usernameInput, password)
    console.log('📦 Login response:', response)
    setStoredAuthToken(response.token)
    setUsername(response.user.username)
    setStatus('authenticated')
    queryClient.clear()
    console.log('✅ Frontend login successful')
  }

  const logout = () => {
    resetAuthState()
  }

  return (
    <AuthContext.Provider value={{ status, username, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }

  return context
}
