import { createAuthorizedFetch } from './authorized-fetch'

const session = (accessToken: string) => ({
  accessToken,
  refreshToken: `refresh-for-${accessToken}`,
  user: { id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', email: 'ada@example.com' },
})

/** A fetch that answers 401 unless the request carries `Bearer <validToken>`, and records what it saw. */
function apiAccepting(validToken: string) {
  const authorizations: (string | null)[] = []
  const fetcher = (async (_url: string, init: RequestInit = {}) => {
    const authorization = new Headers(init.headers).get('authorization')
    authorizations.push(authorization)
    return new Response(null, { status: authorization === `Bearer ${validToken}` ? 200 : 401 })
  }) as typeof fetch
  return { fetcher, authorizations }
}

describe('createAuthorizedFetch', () => {
  it('sends the session\'s access token', async () => {
    const api = apiAccepting('live')
    const authorizedFetch = createAuthorizedFetch({ readSession: () => session('live'), renewSession: async () => undefined, fetcher: api.fetcher })

    const answer = await authorizedFetch('http://api/home/hosting')

    expect(answer.status).toBe(200)
    expect(api.authorizations).toEqual(['Bearer live'])
  })

  it('renews an expired access token once and retries', async () => {
    const api = apiAccepting('renewed')
    const authorizedFetch = createAuthorizedFetch({
      readSession: () => session('expired'),
      renewSession: async () => session('renewed'),
      fetcher: api.fetcher,
    })

    const answer = await authorizedFetch('http://api/home/hosting', { method: 'GET' })

    expect(answer.status).toBe(200)
    expect(api.authorizations).toEqual(['Bearer expired', 'Bearer renewed'])
  })

  it('gives the 401 when the session cannot be renewed', async () => {
    const api = apiAccepting('renewed')
    const authorizedFetch = createAuthorizedFetch({ readSession: () => session('expired'), renewSession: async () => undefined, fetcher: api.fetcher })

    const answer = await authorizedFetch('http://api/home/hosting')

    expect(answer.status).toBe(401)
    expect(api.authorizations).toEqual(['Bearer expired'])
  })

  it('shares one renewal between requests that get a 401 at the same time', async () => {
    const api = apiAccepting('renewed')
    let renewals = 0
    const authorizedFetch = createAuthorizedFetch({
      readSession: () => session('expired'),
      renewSession: async () => { renewals += 1; return session('renewed') },
      fetcher: api.fetcher,
    })

    const answers = await Promise.all([authorizedFetch('http://api/home/hosting'), authorizedFetch('http://api/events/1')])

    expect(answers.map((answer) => answer.status)).toEqual([200, 200])
    expect(renewals).toBe(1)
  })
})
