import Fastify, { type FastifyInstance } from 'fastify'
import type { HealthResponse } from '@partiful-clone/shared'
import { isDatabaseReachable, type Sql } from './database.ts'

export interface AppDependencies {
  sql: Sql
}

/** The Fastify app with every route, built over its dependencies so tests can inject their own. */
export function buildApp({ sql }: AppDependencies, { logger = false } = {}): FastifyInstance {
  const app = Fastify({ logger })

  app.get('/health', async (): Promise<HealthResponse> => ({
    status: 'ok',
    database: (await isDatabaseReachable(sql)) ? 'ok' : 'unreachable',
  }))

  return app
}
