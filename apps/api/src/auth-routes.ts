import type { FastifyInstance } from 'fastify'
import { eq } from 'drizzle-orm'
import { logInRequestSchema, refreshRequestSchema, signUpRequestSchema, type ErrorResponse } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { hashPassword, isPasswordCorrect } from './passwords.ts'
import { users } from './schema.ts'
import { endSession, readSignedInUser, renewSession, startSession } from './sessions.ts'

/** Sign up, log in, refresh and log out with email and password. */
export function registerAuthRoutes(app: FastifyInstance, db: Database, accessTokenSecret: string): void {
  app.post('/auth/sign-up', async (request, reply) => {
    const parsed = signUpRequestSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send(invalidRequest(parsed.error.issues[0]?.message))

    const { email, password } = parsed.data
    const passwordHash = await hashPassword(password)
    const [user] = await db.insert(users).values({ email, passwordHash })
      .onConflictDoNothing({ target: users.email })
      .returning({ id: users.id, email: users.email })
    if (user === undefined) {
      return reply.code(409).send({ error: 'email_taken', message: 'This email is already signed up. Log in instead.' } satisfies ErrorResponse)
    }

    return reply.code(201).send(await startSession(db, accessTokenSecret, user))
  })

  app.post('/auth/log-in', async (request, reply) => {
    const parsed = logInRequestSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send(invalidRequest(parsed.error.issues[0]?.message))

    const { email, password } = parsed.data
    const [user] = await db.select().from(users).where(eq(users.email, email))
    if (user === undefined || !(await isPasswordCorrect(password, user.passwordHash))) {
      return reply.code(401).send({ error: 'invalid_credentials', message: 'Email or password is incorrect' } satisfies ErrorResponse)
    }

    return startSession(db, accessTokenSecret, { id: user.id, email: user.email })
  })

  app.post('/auth/refresh', async (request, reply) => {
    const parsed = refreshRequestSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send(invalidRequest(parsed.error.issues[0]?.message))

    const session = await renewSession(db, accessTokenSecret, parsed.data.refreshToken)
    if (session === undefined) {
      return reply.code(401).send({ error: 'invalid_refresh_token', message: 'Your session has ended. Log in again.' } satisfies ErrorResponse)
    }

    return session
  })

  app.post('/auth/log-out', async (request, reply) => {
    const parsed = refreshRequestSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send(invalidRequest(parsed.error.issues[0]?.message))

    await endSession(db, parsed.data.refreshToken)
    return reply.code(204).send()
  })

  app.get('/me', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) {
      return reply.code(401).send({ error: 'unauthenticated', message: 'Log in to continue' } satisfies ErrorResponse)
    }

    return user
  })
}

function invalidRequest(message = 'The request is invalid'): ErrorResponse {
  return { error: 'invalid_request', message }
}
