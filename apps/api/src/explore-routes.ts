import type { FastifyInstance } from 'fastify'
import { exploreQuerySchema, type ApiError, type Cities, type ExploreCarousels } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { readCities, readCity, readExploreCarousels, readNearestCity } from './explore.ts'
import { readSignedInUser } from './sessions.ts'

/** Explore: the Cities to switch between, and the carousels of one. */
export function registerExploreRoutes(app: FastifyInstance, db: Database, accessTokenSecret: string): void {
  app.get('/explore/cities', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)
    return { cities: await readCities(db) } satisfies Cities
  })

  app.get('/explore', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)

    const query = exploreQuerySchema.safeParse(request.query)
    if (!query.success) {
      return reply.code(400).send({ error: 'invalid_request', message: 'Pick a City or share your location' } satisfies ApiError)
    }
    const city = 'cityId' in query.data
      ? await readCity(db, query.data.cityId)
      : await readNearestCity(db, query.data.latitude, query.data.longitude)
    if (city === undefined) return reply.code(404).send({ error: 'city_not_found', message: 'This City does not exist' } satisfies ApiError)
    return await readExploreCarousels(db, user, city) satisfies ExploreCarousels
  })
}

const UNAUTHENTICATED: ApiError = { error: 'unauthenticated', message: 'Log in to continue' }
