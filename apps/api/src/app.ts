import Fastify, { type FastifyInstance } from 'fastify'
import { drizzle } from 'drizzle-orm/postgres-js'
import type { HealthResponse } from '@partiful-clone/shared'
import { registerAuthRoutes } from './auth-routes.ts'
import { createObjectStorage, type ObjectStorage } from './object-storage.ts'
import { registerProfileRoutes } from './profile-routes.ts'
import { readConfig } from './config.ts'
import { registerEventRoutes } from './event-routes.ts'
import { registerEventPreviewRoutes } from './event-preview-routes.ts'
import { isDatabaseReachable, type Sql } from './database.ts'
import * as schema from './schema.ts'

export interface AppDependencies {
  sql: Sql
  accessTokenSecret?: string
  objectStorage?: ObjectStorage
}

/** The Fastify app with every route, built over its dependencies so tests can inject their own. */
export function buildApp(
  {
    sql,
    accessTokenSecret = readConfig().accessTokenSecret,
    objectStorage = createObjectStorage(readConfig().objectStorage),
  }: AppDependencies,
  { logger = false } = {},
): FastifyInstance {
  const app = Fastify({ logger })
  const db = drizzle(sql, { schema })

  app.get('/health', async (): Promise<HealthResponse> => ({
    status: 'ok',
    database: (await isDatabaseReachable(sql)) ? 'ok' : 'unreachable',
  }))

  registerAuthRoutes(app, db, accessTokenSecret)
  registerEventRoutes(app, db, accessTokenSecret)
  registerEventPreviewRoutes(app, db)
  registerProfileRoutes(app, db, accessTokenSecret, objectStorage)

  return app
}
