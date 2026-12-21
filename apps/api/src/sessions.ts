import { createHash, randomBytes } from 'node:crypto'
import { and, eq, gt } from 'drizzle-orm'
import { SignJWT, jwtVerify } from 'jose'
import type { SessionResponse, SessionUser } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { refreshTokens, users } from './schema.ts'

const ACCESS_TOKEN_LIFETIME = '15m'
const REFRESH_TOKEN_LIFETIME_MS = 90 * 24 * 60 * 60 * 1000

/** Refresh tokens are random; only their hash is stored, so a database leak reveals no session. */
export const hashRefreshToken = (refreshToken: string) => createHash('sha256').update(refreshToken).digest('hex')

/** Starts a session for `user`: a signed access token and a new stored refresh token. */
export async function startSession(db: Database, accessTokenSecret: string, user: SessionUser): Promise<SessionResponse> {
  const refreshToken = randomBytes(32).toString('base64url')
  await db.insert(refreshTokens).values({
    userId: user.id,
    tokenHash: hashRefreshToken(refreshToken),
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_LIFETIME_MS),
  })
  const accessToken = await new SignJWT({ email: user.email })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(ACCESS_TOKEN_LIFETIME)
    .sign(secretKey(accessTokenSecret))
  return { accessToken, refreshToken, user }
}

/** Ends the session that `refreshToken` belongs to. Unknown tokens are ignored. */
export async function endSession(db: Database, refreshToken: string): Promise<void> {
  await db.delete(refreshTokens).where(eq(refreshTokens.tokenHash, hashRefreshToken(refreshToken)))
}

/**
 * Swaps a live refresh token for a new session. Each refresh token works once; an unknown,
 * used or expired one gives `undefined`.
 */
export async function renewSession(db: Database, accessTokenSecret: string, refreshToken: string): Promise<SessionResponse | undefined> {
  const [used] = await db.delete(refreshTokens)
    .where(and(eq(refreshTokens.tokenHash, hashRefreshToken(refreshToken)), gt(refreshTokens.expiresAt, new Date())))
    .returning({ userId: refreshTokens.userId })
  if (used === undefined) return undefined

  const [user] = await db.select({ id: users.id, email: users.email }).from(users).where(eq(users.id, used.userId))
  return user === undefined ? undefined : startSession(db, accessTokenSecret, user)
}

/** The signed-in User an `Authorization: Bearer <access token>` header proves, if it proves one. */
export async function readSignedInUser(authorization: string | undefined, accessTokenSecret: string): Promise<SessionUser | undefined> {
  const accessToken = authorization?.match(/^Bearer (.+)$/)?.[1]
  if (accessToken === undefined) return undefined
  try {
    const { payload } = await jwtVerify(accessToken, secretKey(accessTokenSecret), { algorithms: ['HS256'] })
    if (typeof payload.sub !== 'string' || typeof payload.email !== 'string') return undefined
    return { id: payload.sub, email: payload.email }
  } catch {
    return undefined
  }
}

const secretKey = (accessTokenSecret: string) => new TextEncoder().encode(accessTokenSecret)
