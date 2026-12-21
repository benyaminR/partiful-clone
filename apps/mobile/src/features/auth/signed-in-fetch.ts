import type { Session } from '@partiful-clone/shared'
import { refreshSession } from './auth-api'

/** `fetch` for API routes that need the signed-in User: takes a path, sends the access token. */
export type SignedInFetch = (path: string, init?: RequestInit) => Promise<Response>

export interface SignedInFetchOptions {
  apiUrl: string
  readSession(): Session
  /** Keeps the session a refresh gave, so later requests use it. */
  onSessionRenewed(session: Session): Promise<void>
  /** The API ended the session: the User has to log in again. */
  onSessionEnded(): Promise<void>
  fetcher?: typeof fetch
}

/**
 * Access tokens are short-lived: when the API refuses one, the session is renewed with its refresh
 * token and the request sent once more.
 */
export function createSignedInFetch({ apiUrl, readSession, onSessionRenewed, onSessionEnded, fetcher = fetch }: SignedInFetchOptions): SignedInFetch {
  const send = (path: string, init: RequestInit, session: Session) => {
    const headers = new Headers(init.headers)
    headers.set('authorization', `Bearer ${session.accessToken}`)
    return fetcher(`${apiUrl}${path}`, { ...init, headers })
  }

  return async (path, init = {}) => {
    const session = readSession()
    const answer = await send(path, init, session)
    if (answer.status !== 401) return answer

    const renewal = await refreshSession(apiUrl, session.refreshToken, fetcher)
    if (renewal.isSignedIn) {
      await onSessionRenewed(renewal.session)
      return send(path, init, renewal.session)
    }
    if (renewal.hasSessionEnded) await onSessionEnded()
    return answer
  }
}
