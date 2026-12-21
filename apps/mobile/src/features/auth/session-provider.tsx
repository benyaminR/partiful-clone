import type { SessionResponse } from '@partiful-clone/shared'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { API_URL } from '@/features/health/api-url'
import { secureSessionStorage } from './secure-session-storage'
import { forgetSession, restoreSession } from './session-lifecycle'

type SessionState =
  | { status: 'restoring' }
  | { status: 'signed-out' }
  | { status: 'signed-in', session: SessionResponse }

interface SessionContextValue {
  state: SessionState
  /** Keeps a session from sign up or log in, so it survives app restarts. */
  startSession(session: SessionResponse): Promise<void>
  logOut(): Promise<void>
}

const SessionContext = createContext<SessionContextValue | undefined>(undefined)

/** Restores the stored session on start and holds the signed-in User for every screen. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: 'restoring' })

  useEffect(() => {
    let isMounted = true
    restoreSession(API_URL, secureSessionStorage).then((session) => {
      if (isMounted) setState(session === undefined ? { status: 'signed-out' } : { status: 'signed-in', session })
    })
    return () => { isMounted = false }
  }, [])

  const startSession = useCallback(async (session: SessionResponse) => {
    await secureSessionStorage.saveSession(session)
    setState({ status: 'signed-in', session })
  }, [])

  const logOut = useCallback(async () => {
    if (state.status === 'signed-in') await forgetSession(API_URL, secureSessionStorage, state.session)
    setState({ status: 'signed-out' })
  }, [state])

  const value = useMemo(() => ({ state, startSession, logOut }), [state, startSession, logOut])
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext)
  if (value === undefined) throw new Error('useSession must be used inside a SessionProvider')
  return value
}
