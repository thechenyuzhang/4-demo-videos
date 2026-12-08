import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, loadSession, saveSession, setUnauthorizedHandler, type Session } from './api'

interface AuthState {
  session: Session | null
  login: (username: string, password: string) => Promise<Session>
  logout: () => void
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [session, setSession] = useState<Session | null>(() => loadSession())

  const logout = useCallback(() => {
    saveSession(null)
    setSession(null)
    qc.clear()
  }, [qc])

  const login = useCallback(
    async (username: string, password: string) => {
      const res = await api.login(username, password)
      const s = { token: res.token, user: res.user }
      qc.clear()
      saveSession(s)
      setSession(s)
      return s
    },
    [qc],
  )

  useEffect(() => {
    setUnauthorizedHandler(logout)
    return () => setUnauthorizedHandler(null)
  }, [logout])

  const value = useMemo(() => ({ session, login, logout }), [session, login, logout])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth outside AuthProvider')
  return ctx
}
