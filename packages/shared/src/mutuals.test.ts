import { describe, expect, it } from 'vitest'
import { inviteMutualsRequestSchema, mutualsSchema } from './mutuals.ts'

const ada = { id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'ada' }
const grace = { id: '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'grace' }

describe('mutualsSchema', () => {
  it('accepts a list of Mutuals', () => {
    expect(mutualsSchema.parse({ mutuals: [ada, grace] })).toEqual({ mutuals: [ada, grace] })
  })

  it('accepts no Mutuals', () => {
    expect(mutualsSchema.parse({ mutuals: [] })).toEqual({ mutuals: [] })
  })
})

describe('inviteMutualsRequestSchema', () => {
  it('accepts the Mutuals to invite', () => {
    expect(inviteMutualsRequestSchema.parse({ userIds: [ada.id, grace.id] })).toEqual({ userIds: [ada.id, grace.id] })
  })

  it('rejects inviting nobody', () => {
    expect(inviteMutualsRequestSchema.safeParse({ userIds: [] }).error?.issues[0]?.message).toBe('Choose at least one Mutual')
  })

  it('rejects a User id that is not a uuid', () => {
    expect(inviteMutualsRequestSchema.safeParse({ userIds: ['ada'] }).error?.issues[0]?.message).toBe('Choose a Mutual')
  })
})
