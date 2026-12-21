import type { FastifyInstance } from 'fastify'
import type { ApiError, Mutuals } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { readMutuals } from './mutuals.ts'
import { readSignedInUser } from './sessions.ts'

/** The signed-in User's Mutuals. */
export function registerMutualRoutes(app: FastifyInstance, db: Database, accessTokenSecret: string): void {
  app.get('/me/mutuals', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)
    return { mutuals: await readMutuals(db, user.id) } satisfies Mutuals
  })
}

const UNAUTHENTICATED: ApiError = { error: 'unauthenticated', message: 'Log in to continue' }
