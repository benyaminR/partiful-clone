import { afterAll, describe, expect, inject, it } from 'vitest'
import { healthResponseSchema } from '@partiful-clone/shared'
import { buildApp } from './app.ts'
import { createDatabase } from './database.ts'

describe('GET /health', () => {
  const reachable = createDatabase(inject('databaseUrl'))
  const unreachable = createDatabase('postgres://nobody:nothing@127.0.0.1:1/none', { connectTimeoutSeconds: 1 })

  afterAll(async () => {
    await reachable.sql.end()
    await unreachable.sql.end()
  })

  it('reports ok when the database answers', async () => {
    const response = await buildApp({ sql: reachable.sql }).inject({ method: 'GET', url: '/health' })

    expect(response.statusCode).toBe(200)
    expect(healthResponseSchema.parse(response.json())).toEqual({ status: 'ok', database: 'ok' })
  })

  it('still answers, reporting the database unreachable, when the database is down', async () => {
    const response = await buildApp({ sql: unreachable.sql }).inject({ method: 'GET', url: '/health' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ status: 'ok', database: 'unreachable' })
  })
})
