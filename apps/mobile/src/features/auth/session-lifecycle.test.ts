import type { SessionResponse } from '@partiful-clone/shared'
import { forgetSession, restoreSession, type SessionStorage } from './session-lifecycle'

const user = { id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', email: 'ada@example.com' }
const storedSession: SessionResponse = { accessToken: 'old-access', refreshToken: 'old-refresh', user }
const renewedSession: SessionResponse = { accessToken: 'new-access', refreshToken: 'new-refresh', user }

/** Storage held in memory, standing in for the device's secure store. */
function memoryStorage(initial?: SessionResponse): SessionStorage & { stored: () => SessionResponse | undefined } {
  let session = initial
  return {
    stored: () => session,
    readSession: async () => session,
    saveSession: async (next) => { session = next },
    clearSession: async () => { session = undefined },
  }
}

const respondWith = (status: number, body?: unknown): typeof fetch =>
  (async () => new Response(body === undefined ? null : JSON.stringify(body), { status })) as typeof fetch

describe('restoreSession', () => {
  it('is signed out when no session is stored', async () => {
    const storage = memoryStorage()

    await expect(restoreSession('http://api', storage, respondWith(500))).resolves.toBeUndefined()
  })

  it('renews a stored session and stores the renewed one, so the User stays signed in across restarts', async () => {
    const storage = memoryStorage(storedSession)

    await expect(restoreSession('http://api', storage, respondWith(200, renewedSession))).resolves.toEqual(renewedSession)
    expect(storage.stored()).toEqual(renewedSession)
  })

  it('forgets a stored session the API has ended', async () => {
    const storage = memoryStorage(storedSession)
    const ended = respondWith(401, { error: 'invalid_refresh_token', message: 'Your session has ended. Log in again.' })

    await expect(restoreSession('http://api', storage, ended)).resolves.toBeUndefined()
    expect(storage.stored()).toBeUndefined()
  })

  it('keeps a stored session when the server is unreachable, to try again on the next start', async () => {
    const storage = memoryStorage(storedSession)
    const failing = (async () => { throw new TypeError('Network request failed') }) as typeof fetch

    await expect(restoreSession('http://api', storage, failing)).resolves.toBeUndefined()
    expect(storage.stored()).toEqual(storedSession)
  })
})

describe('forgetSession', () => {
  it('ends the session on the API and clears it from storage', async () => {
    const storage = memoryStorage(storedSession)
    const loggedOut: string[] = []
    const fetcher = (async (url: string, init: RequestInit) => {
      loggedOut.push(`${url} ${String(init.body)}`)
      return new Response(null, { status: 204 })
    }) as typeof fetch

    await forgetSession('http://api', storage, storedSession, fetcher)

    expect(loggedOut).toEqual(['http://api/auth/log-out {"refreshToken":"old-refresh"}'])
    expect(storage.stored()).toBeUndefined()
  })

  it('clears the session from storage even when the server is unreachable', async () => {
    const storage = memoryStorage(storedSession)
    const failing = (async () => { throw new TypeError('Network request failed') }) as typeof fetch

    await forgetSession('http://api', storage, storedSession, failing)

    expect(storage.stored()).toBeUndefined()
  })
})
