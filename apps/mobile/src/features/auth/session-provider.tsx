import type { OwnProfile, Session } from '@partiful-clone/shared'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { API_URL } from '@/features/health/api-url'
import { readOwnProfile } from '@/features/profile/profile-api'
import { needsProfileSetup } from '@/features/profile/profile-setup'
import { secureSessionStorage } from './secure-session-storage'
import { refreshSession } from './auth-api'
import { createAuthorizedFetch } from './authorized-fetch'
import { forgetSession, restoreSession } from './session-lifecycle'
import type { SignedInFetch } from './signed-in-fetch'

/** The tab a User lands on once profile setup is over: Home, or Create after "Create your first event". */
export type Landing = 'home' | 'create'

type SessionStage =
  | { status: 'restoring' }
  | { status: 'signed-out' }
  | { status: 'signed-in', session: Session, isSettingUpProfile: boolean, landing: Landing }

interface SessionContextValue {
  stage: SessionStage
  /** The signed-in User's own profile, once read. */
  profile: OwnProfile | undefined
  /** Keeps a session from sign up or log in, so it survives app restarts. */
  startSession(session: Session): Promise<void>
  logOut(): Promise<void>
  /** A fetch that proves the signed-in User to the API, renewing the session when it must. */
  authorizedFetch: typeof fetch
  /** `fetch` for routes that need the signed-in User. */
  signedInFetch: SignedInFetch
  /** Holds a profile the API saved, so every screen shows it. */
  keepProfile(profile: OwnProfile): void
  /** Ends profile setup and its prompts, landing on Home or Create. */
  finishProfileSetup(landing: Landing): void
}

const SessionContext = createContext<SessionContextValue | undefined>(undefined)

/**
 * Restores the stored session on start and holds the signed-in User and their profile for every
 * screen. A User whose profile has no name yet is sent through profile setup.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [stage, setStage] = useState<SessionStage>({ status: 'restoring' })
  const [profile, setProfile] = useState<OwnProfile>()
  const sessionRef = useRef<Session | undefined>(undefined)

  const endSession = useCallback(async () => {
    sessionRef.current = undefined
    await secureSessionStorage.clearSession()
    setProfile(undefined)
    setStage({ status: 'signed-out' })
  }, [])

  // One stable function with one shared renewal for the whole Session: refresh tokens are single-use.
  // It is built on its first call rather than during render, because building it hands over
  // functions that read `sessionRef`.
  const sharedFetchRef = useRef<typeof fetch | undefined>(undefined)
  const authorizedFetch = useCallback<typeof fetch>((input, init) => {
    sharedFetchRef.current ??= createAuthorizedFetch({
      readSession() {
        if (sessionRef.current === undefined) throw new Error('No User is signed in')
        return sessionRef.current
      },
      async renewSession() {
        if (sessionRef.current === undefined) return undefined
        const result = await refreshSession(API_URL, sessionRef.current.refreshToken)
        if (result.isSignedIn) {
          sessionRef.current = result.session
          await secureSessionStorage.saveSession(result.session)
          setStage((current) => current.status === 'signed-in' ? { ...current, session: result.session } : current)
          return result.session
        }
        if (result.hasSessionEnded) await endSession()
        return undefined
      },
    })
    return sharedFetchRef.current(input, init)
  }, [endSession])

  const signedInFetch = useCallback<SignedInFetch>((path, init) => authorizedFetch(`${API_URL}${path}`, init), [authorizedFetch])

  /** Signs `session` in once its profile is read, to know whether profile setup comes first. */
  const signIn = useCallback(async (session: Session) => {
    sessionRef.current = session
    const result = await readOwnProfile(signedInFetch)
    if (result.isSaved) setProfile(result.profile)
    setStage({ status: 'signed-in', session: sessionRef.current ?? session, isSettingUpProfile: needsProfileSetup(result), landing: 'home' })
  }, [signedInFetch])

  useEffect(() => {
    let isMounted = true
    restoreSession(API_URL, secureSessionStorage).then(async (session) => {
      if (!isMounted) return
      if (session === undefined) setStage({ status: 'signed-out' })
      else await signIn(session)
    })
    return () => { isMounted = false }
  }, [signIn])

  const startSession = useCallback(async (session: Session) => {
    await secureSessionStorage.saveSession(session)
    await signIn(session)
  }, [signIn])

  const logOut = useCallback(async () => {
    try {
      if (sessionRef.current !== undefined) await forgetSession(API_URL, secureSessionStorage, sessionRef.current)
    } finally {
      await endSession()
    }
  }, [endSession])

  const finishProfileSetup = useCallback((landing: Landing) => {
    setStage((current) => current.status === 'signed-in' ? { ...current, isSettingUpProfile: false, landing } : current)
  }, [])

  const value = useMemo(
    () => ({ stage, profile, startSession, logOut, authorizedFetch, signedInFetch, keepProfile: setProfile, finishProfileSetup }),
    [stage, profile, startSession, logOut, authorizedFetch, signedInFetch, finishProfileSetup],
  )
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext)
  if (value === undefined) throw new Error('useSession must be used inside a SessionProvider')
  return value
}
