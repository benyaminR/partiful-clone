import { logIn, logOut, refreshSession, signUp } from './auth-api'

const session = {
  accessToken: 'access',
  refreshToken: 'refresh',
  user: { id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', email: 'ada@example.com' },
}

const respondWith = (status: number, body?: unknown): typeof fetch =>
  (async () => new Response(body === undefined ? null : JSON.stringify(body), { status })) as typeof fetch

const failing = (async () => { throw new TypeError('Network request failed') }) as typeof fetch

describe('signUp', () => {
  it('posts the sign up and gives the new session', async () => {
    const requests: { url: string, body: unknown }[] = []
    const fetcher = (async (url: string, init: RequestInit) => {
      requests.push({ url, body: JSON.parse(String(init.body)) })
      return new Response(JSON.stringify(session), { status: 201 })
    }) as typeof fetch

    const result = await signUp('http://api', { email: 'ada@example.com', password: 'correct-horse', acceptedTerms: true }, fetcher)

    expect(result).toEqual({ isSignedIn: true, session })
    expect(requests).toEqual([{ url: 'http://api/auth/sign-up', body: { email: 'ada@example.com', password: 'correct-horse', acceptedTerms: true } }])
  })

  it('gives the API\'s message when the email is taken', async () => {
    const fetcher = respondWith(409, { error: 'email_taken', message: 'This email is already signed up. Log in instead.' })

    await expect(signUp('http://api', { email: 'ada@example.com', password: 'correct-horse', acceptedTerms: true }, fetcher))
      .resolves.toEqual({ isSignedIn: false, message: 'This email is already signed up. Log in instead.' })
  })

  it('says the server is unreachable on a network error', async () => {
    await expect(signUp('http://api', { email: 'ada@example.com', password: 'correct-horse', acceptedTerms: true }, failing))
      .resolves.toEqual({ isSignedIn: false, message: 'Can\'t reach the server. Try again.' })
  })
})

describe('logIn', () => {
  it('gives the session for the right credentials', async () => {
    await expect(logIn('http://api', { email: 'ada@example.com', password: 'correct-horse' }, respondWith(200, session)))
      .resolves.toEqual({ isSignedIn: true, session })
  })

  it('gives the API\'s message for a bad password', async () => {
    const fetcher = respondWith(401, { error: 'invalid_credentials', message: 'Email or password is incorrect' })

    await expect(logIn('http://api', { email: 'ada@example.com', password: 'wrong' }, fetcher))
      .resolves.toEqual({ isSignedIn: false, message: 'Email or password is incorrect' })
  })

  it('treats a body that breaks the contract as a failure', async () => {
    await expect(logIn('http://api', { email: 'ada@example.com', password: 'x' }, respondWith(200, { accessToken: 'a' })))
      .resolves.toEqual({ isSignedIn: false, message: 'Something went wrong. Try again.' })
  })
})

describe('refreshSession', () => {
  it('posts the refresh token and gives the renewed session', async () => {
    const requests: { url: string, body: unknown }[] = []
    const fetcher = (async (url: string, init: RequestInit) => {
      requests.push({ url, body: JSON.parse(String(init.body)) })
      return new Response(JSON.stringify(session), { status: 200 })
    }) as typeof fetch

    await expect(refreshSession('http://api', 'old-refresh', fetcher)).resolves.toEqual({ isSignedIn: true, session })
    expect(requests).toEqual([{ url: 'http://api/auth/refresh', body: { refreshToken: 'old-refresh' } }])
  })

  it('reports a session the API has ended', async () => {
    const fetcher = respondWith(401, { error: 'invalid_refresh_token', message: 'Your session has ended. Log in again.' })

    await expect(refreshSession('http://api', 'old-refresh', fetcher))
      .resolves.toEqual({ isSignedIn: false, message: 'Your session has ended. Log in again.', hasSessionEnded: true })
  })

  it('does not report the session as ended when the server is unreachable', async () => {
    await expect(refreshSession('http://api', 'old-refresh', failing))
      .resolves.toEqual({ isSignedIn: false, message: 'Can\'t reach the server. Try again.' })
  })
})

describe('logOut', () => {
  it('posts the refresh token to end the session', async () => {
    const requests: { url: string, body: unknown }[] = []
    const fetcher = (async (url: string, init: RequestInit) => {
      requests.push({ url, body: JSON.parse(String(init.body)) })
      return new Response(null, { status: 204 })
    }) as typeof fetch

    await logOut('http://api', 'refresh', fetcher)

    expect(requests).toEqual([{ url: 'http://api/auth/log-out', body: { refreshToken: 'refresh' } }])
  })

  it('does not throw when the server is unreachable', async () => {
    await expect(logOut('http://api', 'refresh', failing)).resolves.toBeUndefined()
  })
})
