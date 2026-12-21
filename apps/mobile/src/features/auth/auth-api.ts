import {
  errorResponseSchema,
  sessionResponseSchema,
  type LogInRequest,
  type SessionResponse,
  type SignUpRequest,
} from '@partiful-clone/shared'

/** What the API made of a sign up, log in or refresh: a session, or a message to show. */
export type AuthResult =
  | { isSignedIn: true, session: SessionResponse }
  | { isSignedIn: false, message: string, hasSessionEnded?: true }

const UNREACHABLE = 'Can\'t reach the server. Try again.'
const UNEXPECTED = 'Something went wrong. Try again.'

export const signUp = async (apiUrl: string, request: SignUpRequest, fetcher: typeof fetch = fetch): Promise<AuthResult> =>
  withoutStatus(await requestSession(fetcher, `${apiUrl}/auth/sign-up`, request))

export const logIn = async (apiUrl: string, request: LogInRequest, fetcher: typeof fetch = fetch): Promise<AuthResult> =>
  withoutStatus(await requestSession(fetcher, `${apiUrl}/auth/log-in`, request))

/** Swaps a refresh token for a new session. `hasSessionEnded` means the token is no good any more. */
export async function refreshSession(apiUrl: string, refreshToken: string, fetcher: typeof fetch = fetch): Promise<AuthResult> {
  const result = await requestSession(fetcher, `${apiUrl}/auth/refresh`, { refreshToken })
  return !result.isSignedIn && result.status === 401
    ? { isSignedIn: false, message: result.message, hasSessionEnded: true }
    : withoutStatus(result)
}

/** Ends the session on the API. Best effort: the app forgets the session whatever the answer. */
export async function logOut(apiUrl: string, refreshToken: string, fetcher: typeof fetch = fetch): Promise<void> {
  try {
    await postJson(fetcher, `${apiUrl}/auth/log-out`, { refreshToken })
  } catch {
    // The refresh token is forgotten locally anyway and expires on its own.
  }
}

/** An AuthResult that still carries the HTTP status of a refusal. */
type SessionRequestResult =
  | { isSignedIn: true, session: SessionResponse }
  | { isSignedIn: false, message: string, status?: number }

async function requestSession(fetcher: typeof fetch, url: string, body: object): Promise<SessionRequestResult> {
  let response: Response
  try {
    response = await postJson(fetcher, url, body)
  } catch {
    return { isSignedIn: false, message: UNREACHABLE }
  }
  const json: unknown = await response.json().catch(() => undefined)
  if (!response.ok) {
    const error = errorResponseSchema.safeParse(json)
    return { isSignedIn: false, message: error.success ? error.data.message : UNEXPECTED, status: response.status }
  }
  const session = sessionResponseSchema.safeParse(json)
  return session.success ? { isSignedIn: true, session: session.data } : { isSignedIn: false, message: UNEXPECTED }
}

function withoutStatus(result: SessionRequestResult): AuthResult {
  return result.isSignedIn ? result : { isSignedIn: false, message: result.message }
}

const postJson = (fetcher: typeof fetch, url: string, body: object) =>
  fetcher(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
