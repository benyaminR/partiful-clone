import type { FastifyInstance } from 'fastify'
import { searchQuerySchema, type ApiError, type SearchResults } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { search } from './search.ts'
import { readSignedInUser } from './sessions.ts'

/** Global search over Public Events and Users. */
export function registerSearchRoutes(app: FastifyInstance, db: Database, accessTokenSecret: string): void {
  app.get('/search', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)

    const query = searchQuerySchema.safeParse(request.query)
    if (!query.success) {
      return reply.code(400).send({ error: 'invalid_request', message: 'Enter something to search for' } satisfies ApiError)
    }
    return await search(db, user, query.data.q, query.data.tab) satisfies SearchResults
  })
}

const UNAUTHENTICATED: ApiError = { error: 'unauthenticated', message: 'Log in to continue' }
