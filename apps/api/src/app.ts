import Fastify, { type FastifyInstance } from 'fastify'
import { drizzle } from 'drizzle-orm/postgres-js'
import type { HealthResponse } from '@partiful-clone/shared'
import { registerAuthRoutes } from './auth-routes.ts'
import { createNominatimLocationSearch, type LocationSearch } from './location-search.ts'
import { registerLocationRoutes } from './location-routes.ts'
import { createObjectStorage, type ObjectStorage } from './object-storage.ts'
import { registerProfileRoutes } from './profile-routes.ts'
import { readConfig } from './config.ts'
import { registerEventRoutes } from './event-routes.ts'
import { registerEventPreviewRoutes } from './event-preview-routes.ts'
import { registerNotificationRoutes } from './notification-routes.ts'
import { isDatabaseReachable, type Sql } from './database.ts'
import { IMAGE_CONTENT_TYPES, MAX_IMAGE_BYTES } from './images.ts'
import * as schema from './schema.ts'

export interface AppDependencies {
  sql: Sql
  accessTokenSecret?: string
  objectStorage?: ObjectStorage
  locationSearch?: LocationSearch
}

/** The Fastify app with every route, built over its dependencies so tests can inject their own. */
export function buildApp(
  {
    sql,
    accessTokenSecret = readConfig().accessTokenSecret,
    objectStorage = createObjectStorage(readConfig().objectStorage),
    locationSearch = createNominatimLocationSearch(readConfig().nominatim),
  }: AppDependencies,
  { logger = false } = {},
): FastifyInstance {
  const app = Fastify({ logger })
  const db = drizzle(sql, { schema })

  app.get('/health', async (): Promise<HealthResponse> => ({
    status: 'ok',
    database: (await isDatabaseReachable(sql)) ? 'ok' : 'unreachable',
  }))

  // Images (profile photos, Covers) arrive as their raw bytes, typed by their Content-Type.
  app.addContentTypeParser(IMAGE_CONTENT_TYPES, { parseAs: 'buffer', bodyLimit: MAX_IMAGE_BYTES }, (_request, body, done) => done(null, body))

  registerAuthRoutes(app, db, accessTokenSecret)
  registerEventRoutes(app, db, accessTokenSecret, objectStorage)
  registerEventPreviewRoutes(app, db)
  registerProfileRoutes(app, db, accessTokenSecret, objectStorage)
  registerLocationRoutes(app, accessTokenSecret, locationSearch)
  registerNotificationRoutes(app, db, accessTokenSecret)

  return app
}
