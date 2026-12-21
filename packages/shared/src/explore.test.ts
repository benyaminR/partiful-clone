import { describe, expect, it } from 'vitest'
import { exploreQuerySchema } from './explore.ts'

const cityId = '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'

describe('exploreQuerySchema', () => {
  it('accepts a City, or the device location for Near me', () => {
    expect(exploreQuerySchema.parse({ cityId })).toEqual({ cityId })
    expect(exploreQuerySchema.parse({ latitude: '40.7', longitude: '-74' })).toEqual({ latitude: 40.7, longitude: -74 })
  })

  it('rejects a query with neither, or with half a location', () => {
    expect(exploreQuerySchema.safeParse({}).success).toBe(false)
    expect(exploreQuerySchema.safeParse({ latitude: '40.7' }).success).toBe(false)
  })

  it('rejects coordinates off the globe and a City that is not an id', () => {
    expect(exploreQuerySchema.safeParse({ latitude: '91', longitude: '0' }).success).toBe(false)
    expect(exploreQuerySchema.safeParse({ cityId: 'new-york' }).success).toBe(false)
  })
})
