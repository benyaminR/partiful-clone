import type { Session } from '@partiful-clone/shared'

interface AuthorizedFetchDependencies {
  /** The current session. */
  readSession(): Session
  /** Swaps the session's refresh token for a new session, or gives `undefined` if it cannot. */
  renewSession(): Promise<Session | undefined>
  fetcher?: typeof fetch
}

/**
 * A fetch that proves the signed-in User with the session's access token. Access tokens are
 * short-lived, so a 401 renews the session once and retries. Refresh tokens are single-use, so
 * requests that get a 401 at the same time share one renewal.
 */
export function createAuthorizedFetch({ readSession, renewSession, fetcher = fetch }: AuthorizedFetchDependencies): typeof fetch {
  const send = (input: RequestInfo, init: RequestInit | undefined, session: Session) => {
    const headers = new Headers(init?.headers)
    headers.set('authorization', `Bearer ${session.accessToken}`)
    return fetcher(input, { ...init, headers })
  }

  let renewal: Promise<Session | undefined> | undefined
  const renewOnce = () => {
    renewal ??= renewSession().finally(() => { renewal = undefined })
    return renewal
  }

  return (async (input: RequestInfo, init?: RequestInit) => {
    const answer = await send(input, init, readSession())
    if (answer.status !== 401) return answer
    const renewed = await renewOnce()
    return renewed === undefined ? answer : send(input, init, renewed)
  }) as typeof fetch
}
