import type { FastifyInstance } from 'fastify'
import { locationSuggestionsQuerySchema, type ApiError, type LocationSuggestionsResponse } from '@partiful-clone/shared'
import { LocationSearchUnavailable, type LocationSearch } from './location-search.ts'
import { readSignedInUser } from './sessions.ts'

/** Location Suggestions for the Event editor's location field. Free text stays allowed whatever they answer. */
export function registerLocationRoutes(app: FastifyInstance, accessTokenSecret: string, locationSearch: LocationSearch): void {
  app.get('/location-suggestions', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send({ error: 'unauthenticated', message: 'Log in to continue' } satisfies ApiError)

    const parsed = locationSuggestionsQuerySchema.safeParse(request.query)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }

    try {
      return { suggestions: await locationSearch.suggest(parsed.data.query) } satisfies LocationSuggestionsResponse
    } catch (error) {
      if (!(error instanceof LocationSearchUnavailable)) throw error
      request.log.warn({ err: error }, 'Location search failed')
      return reply.code(502).send({
        error: 'location_search_unavailable', message: 'Location suggestions are unavailable. Type the location instead.',
      } satisfies ApiError)
    }
  })
}
