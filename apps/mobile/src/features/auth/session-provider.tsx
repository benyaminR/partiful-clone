import type { Session } from '@partiful-clone/shared'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { API_URL } from '@/features/health/api-url'
import { refreshSession } from './auth-api'
import { createAuthorizedFetch } from './authorized-fetch'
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
  /** A fetch that proves the signed-in User to the API, renewing the session when it must. */
  authorizedFetch: typeof fetch
}

const SessionContext = createContext<SessionContextValue | undefined>(undefined)

/** Restores the stored session on start and holds the signed-in User for every screen. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [stage, setStage] = useState<SessionStage>({ status: 'restoring' })
  const stageRef = useRef(stage)
  useEffect(() => { stageRef.current = stage }, [stage])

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

  // One stable function with one shared renewal for the whole Session. It is built on its first
  // call rather than during render, because building it hands over functions that read `stageRef`.
  const sharedFetchRef = useRef<typeof fetch | undefined>(undefined)
  const authorizedFetch = useCallback<typeof fetch>((input, init) => {
    sharedFetchRef.current ??= createAuthorizedFetch({
      readSession() {
        const current = stageRef.current
        if (current.status !== 'signed-in') throw new Error('authorizedFetch needs a signed-in User')
        return current.session
      },
      async renewSession() {
        const current = stageRef.current
        if (current.status !== 'signed-in') return undefined
        const result = await refreshSession(API_URL, current.session.refreshToken)
        if (result.isSignedIn) {
          await secureSessionStorage.saveSession(result.session)
          stageRef.current = { status: 'signed-in', session: result.session }
          setStage(stageRef.current)
          return result.session
        }
        if (result.hasSessionEnded) {
          await secureSessionStorage.clearSession()
          setStage({ status: 'signed-out' })
        }
        return undefined
      },
    })
    return sharedFetchRef.current(input, init)
  }, [])

  const value = useMemo(() => ({ stage, startSession, logOut, authorizedFetch }), [stage, startSession, logOut, authorizedFetch])
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext)
  if (value === undefined) throw new Error('useSession must be used inside a SessionProvider')
  return value
}
