import { describe, expect, it } from 'vitest'
import { blockListSchema, optOutListSchema } from './safety.ts'

const id = '7b0e7a52-3c1c-4d0e-9a7e-2f1f1d3c8a11'

describe('blockListSchema', () => {
  it('carries each blocked User\'s id and display name, and nothing else of them', () => {
    const list = blockListSchema.parse({ blockedUsers: [{ id, displayName: 'ada', email: 'ada@example.com' }] })

    expect(list).toEqual({ blockedUsers: [{ id, displayName: 'ada' }] })
  })

  it('rejects a blocked User without an id', () => {
    expect(blockListSchema.safeParse({ blockedUsers: [{ displayName: 'ada' }] }).success).toBe(false)
  })
})

describe('optOutListSchema', () => {
  it('carries each Host the User opted out of, by id and display name', () => {
    const list = optOutListSchema.parse({ hosts: [{ id, displayName: 'grace' }] })

    expect(list).toEqual({ hosts: [{ id, displayName: 'grace' }] })
  })

  it('rejects a Host whose id is not a uuid', () => {
    expect(optOutListSchema.safeParse({ hosts: [{ id: 'grace', displayName: 'grace' }] }).success).toBe(false)
  })
})
