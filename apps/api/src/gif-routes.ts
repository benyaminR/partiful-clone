import type { FastifyInstance } from 'fastify'
import { gifSearchQuerySchema, type ApiError, type GifPicker, type GifSearchResponse } from '@partiful-clone/shared'
import { GifSearchUnavailable, type GifSearch } from './gif-search.ts'
import { readSignedInUser } from './sessions.ts'

/** The GIF picker of the Comment composer and the Cover picker. Without a Giphy key (`gifSearch` is `null`) it is hidden. */
export function registerGifRoutes(app: FastifyInstance, accessTokenSecret: string, gifSearch: GifSearch | null): void {
  app.get('/gifs/picker', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)

    return { isAvailable: gifSearch !== null } satisfies GifPicker
  })

  app.get('/gifs', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)
    if (gifSearch === null) return reply.code(404).send({ error: 'gifs_unavailable', message: 'GIFs are unavailable' } satisfies ApiError)

    const parsed = gifSearchQuerySchema.safeParse(request.query)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }

    try {
      return { gifs: await gifSearch.search(parsed.data.query) } satisfies GifSearchResponse
    } catch (error) {
      if (!(error instanceof GifSearchUnavailable)) throw error
      request.log.warn({ err: error }, 'GIF search failed')
      return reply.code(502).send({ error: 'gif_search_unavailable', message: 'GIFs are unavailable right now. Try again.' } satisfies ApiError)
    }
  })
}

const UNAUTHENTICATED: ApiError = { error: 'unauthenticated', message: 'Log in to continue' }
