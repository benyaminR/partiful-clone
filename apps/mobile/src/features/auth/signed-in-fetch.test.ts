import type { Session } from '@partiful-clone/shared'
import { createSignedInFetch } from './signed-in-fetch'

const user = { id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', email: 'ada@example.com' }
const session: Session = { accessToken: 'old-access', refreshToken: 'old-refresh', user }
const renewed: Session = { accessToken: 'new-access', refreshToken: 'new-refresh', user }

interface SentRequest { url: string, authorization: string | null, method?: string }

/** A fake API: accepts only `validAccessToken`, and answers a refresh with `refreshAnswer`. */
function fakeApi(validAccessToken: string, refreshAnswer: { status: number, body: unknown }) {
  const sent: SentRequest[] = []
  const fetcher = (async (url: string, init: RequestInit = {}) => {
    const authorization = new Headers(init.headers).get('authorization')
    sent.push({ url, authorization, method: init.method })
    if (url.endsWith('/auth/refresh')) return new Response(JSON.stringify(refreshAnswer.body), { status: refreshAnswer.status })
    return authorization === `Bearer ${validAccessToken}`
      ? new Response('{"ok":true}', { status: 200 })
      : new Response(JSON.stringify({ error: 'unauthenticated', message: 'Log in to continue' }), { status: 401 })
  }) as typeof fetch
  return { sent, fetcher }
}

function signedInFetchOver(fetcher: typeof fetch) {
  const events: string[] = []
  const signedInFetch = createSignedInFetch({
    apiUrl: 'http://api',
    readSession: () => session,
    onSessionRenewed: async (next) => { events.push(`renewed ${next.accessToken}`) },
    onSessionEnded: async () => { events.push('ended') },
    fetcher,
  })
  return { signedInFetch, events }
}

describe('createSignedInFetch', () => {
  it('sends the access token of the session', async () => {
    const { sent, fetcher } = fakeApi('old-access', { status: 500, body: {} })
    const { signedInFetch } = signedInFetchOver(fetcher)

    const answer = await signedInFetch('/me/profile', { method: 'GET' })

    expect(answer.status).toBe(200)
    expect(sent).toEqual([{ url: 'http://api/me/profile', authorization: 'Bearer old-access', method: 'GET' }])
  })

  it('renews an expired session once and sends the request again', async () => {
    const { sent, fetcher } = fakeApi('new-access', { status: 200, body: renewed })
    const { signedInFetch, events } = signedInFetchOver(fetcher)

    const answer = await signedInFetch('/me/profile')

    expect(answer.status).toBe(200)
    expect(events).toEqual(['renewed new-access'])
    expect(sent.map(({ url, authorization }) => [url, authorization])).toEqual([
      ['http://api/me/profile', 'Bearer old-access'],
      ['http://api/auth/refresh', null],
      ['http://api/me/profile', 'Bearer new-access'],
    ])
  })

  it('reports a session the API has ended', async () => {
    const { fetcher } = fakeApi('new-access', { status: 401, body: { error: 'invalid_refresh_token', message: 'Your session has ended. Log in again.' } })
    const { signedInFetch, events } = signedInFetchOver(fetcher)

    const answer = await signedInFetch('/me/profile')

    expect(answer.status).toBe(401)
    expect(events).toEqual(['ended'])
  })
})
