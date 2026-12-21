import type { Session } from '@partiful-clone/shared'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { API_URL } from '@/features/health/api-url'
import { secureSessionStorage } from './secure-session-storage'
import { forgetSession, restoreSession } from './session-lifecycle'

type SessionStage =
  | { status: 'restoring' }
  | { status: 'signed-out' }
  | { status: 'signed-in', session: Session }

interface SessionContextValue {
  stage: SessionStage
  /** Keeps a session from sign up or log in, so it survives app restarts. */
  startSession(session: Session): Promise<void>
  logOut(): Promise<void>
}

const SessionContext = createContext<SessionContextValue | undefined>(undefined)

/** Restores the stored session on start and holds the signed-in User for every screen. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [stage, setStage] = useState<SessionStage>({ status: 'restoring' })

  useEffect(() => {
    let isMounted = true
    restoreSession(API_URL, secureSessionStorage).then((session) => {
      if (isMounted) setStage(session === undefined ? { status: 'signed-out' } : { status: 'signed-in', session })
    })
    return () => { isMounted = false }
  }, [])

  const startSession = useCallback(async (session: Session) => {
    await secureSessionStorage.saveSession(session)
    setStage({ status: 'signed-in', session })
  }, [])

  const logOut = useCallback(async () => {
    try {
      if (stage.status === 'signed-in') await forgetSession(API_URL, secureSessionStorage, stage.session)
    } finally {
      setStage({ status: 'signed-out' })
    }
  }, [stage])

  const value = useMemo(() => ({ stage, startSession, logOut }), [stage, startSession, logOut])
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext)
  if (value === undefined) throw new Error('useSession must be used inside a SessionProvider')
  return value
}
