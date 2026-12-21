import { describe, expect, it } from 'vitest'
import { healthResponseSchema } from './health.ts'

describe('healthResponseSchema', () => {
  it('accepts a healthy API with a reachable database', () => {
    expect(healthResponseSchema.parse({ status: 'ok', database: 'ok' })).toEqual({ status: 'ok', database: 'ok' })
  })

  it('accepts a running API whose database is unreachable', () => {
    expect(healthResponseSchema.safeParse({ status: 'ok', database: 'unreachable' }).success).toBe(true)
  })

  it('rejects an unknown database state', () => {
    expect(healthResponseSchema.safeParse({ status: 'ok', database: 'maybe' }).success).toBe(false)
  })
})
