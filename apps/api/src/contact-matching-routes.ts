import type { FastifyInstance } from 'fastify'
import { contactMatchingRequestSchema, type ApiError, type ContactMatches } from '@partiful-clone/shared'
import { matchContacts } from './contact-matching.ts'
import type { Database } from './database.ts'
import { readSignedInUser } from './sessions.ts'

/** Contact Matching: the signed-in User's device contacts' phone numbers in, their Contact Matches out, never a phone number. */
export function registerContactMatchingRoutes(app: FastifyInstance, db: Database, accessTokenSecret: string): void {
  app.put('/me/contact-matches', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send({ error: 'unauthenticated', message: 'Log in to continue' } satisfies ApiError)

    const parsed = contactMatchingRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }
    return { contactMatches: await matchContacts(db, user.id, parsed.data.phoneNumbers) } satisfies ContactMatches
  })
}
