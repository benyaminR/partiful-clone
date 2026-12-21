import type { Session } from '@partiful-clone/shared'
import { logOut, refreshSession } from './auth-api'

/** Where the app keeps the session between starts. On a device this is the secure store. */
export interface SessionStorage {
  readSession(): Promise<Session | undefined>
  saveSession(session: Session): Promise<void>
  clearSession(): Promise<void>
}

/**
 * Picks up the session stored on a previous start by renewing it with the API. A session the API
 * has ended is forgotten; one that could not be renewed for lack of a network keeps the User signed
 * in with the stored session, to be renewed on the next start.
 */
export async function restoreSession(apiUrl: string, storage: SessionStorage, fetcher: typeof fetch = fetch): Promise<Session | undefined> {
  const stored = await storage.readSession()
  if (stored === undefined) return undefined

  const result = await refreshSession(apiUrl, stored.refreshToken, fetcher)
  if (result.isSignedIn) {
    await storage.saveSession(result.session)
    return result.session
  }
  if (!result.hasSessionEnded) return stored
  await storage.clearSession()
  return undefined
}

/** Logs out: ends the session on the API, then clears it from storage whatever the API said. */
export async function forgetSession(apiUrl: string, storage: SessionStorage, session: Session, fetcher: typeof fetch = fetch): Promise<void> {
  try {
    await logOut(apiUrl, session.refreshToken, fetcher)
  } finally {
    await storage.clearSession()
  }
}
