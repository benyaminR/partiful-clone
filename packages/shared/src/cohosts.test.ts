import { describe, expect, it } from 'vitest'
import { addCohostRequestSchema, cohostLink, cohostLinkRequestSchema, manageHostsSchema } from './cohosts.ts'

const host = { id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'ada' }
const cohost = { id: '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'grace' }
const guest = { id: '8f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'linus' }

describe('manageHostsSchema', () => {
  it('accepts the Host, the Cohosts, the Guests who could become Cohosts and the Cohost Link', () => {
    const manageHosts = { host, cohosts: [cohost], guests: [guest], cohostLink: 'partiful-clone://cohost/abc' }

    expect(manageHostsSchema.parse(manageHosts)).toEqual(manageHosts)
  })

  it('accepts no Cohost Link while Add Cohost Via Link is off', () => {
    expect(manageHostsSchema.safeParse({ host, cohosts: [], guests: [], cohostLink: null }).success).toBe(true)
  })
})

describe('addCohostRequestSchema', () => {
  it('accepts the User to make a Cohost', () => {
    expect(addCohostRequestSchema.parse({ userId: cohost.id })).toEqual({ userId: cohost.id })
  })

  it('rejects a request without a User', () => {
    expect(addCohostRequestSchema.safeParse({}).success).toBe(false)
  })
})

describe('cohostLinkRequestSchema', () => {
  it('turns Add Cohost Via Link on or off', () => {
    expect(cohostLinkRequestSchema.parse({ isEnabled: true })).toEqual({ isEnabled: true })
    expect(cohostLinkRequestSchema.safeParse({ isEnabled: 'yes' }).success).toBe(false)
  })
})

describe('cohostLink', () => {
  it('is the custom-scheme link that grants Cohost on open', () => {
    expect(cohostLink('abc123')).toBe('partiful-clone://cohost/abc123')
  })
})
