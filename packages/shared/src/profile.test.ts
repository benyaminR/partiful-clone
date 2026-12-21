import { describe, expect, it } from 'vitest'
import { ownProfileSchema, profileLink, profileUpdateRequestSchema, userProfileSchema } from './profile.ts'

describe('profileUpdateRequestSchema', () => {
  it('normalises a phone number written with spaces, dashes and brackets to E.164', () => {
    expect(profileUpdateRequestSchema.parse({ phone: '+1 (212) 555-0100' }).phone).toBe('+12125550100')
  })
})

describe('profileUpdateRequestSchema phone', () => {
  it('reads a leading 00 as the international prefix', () => {
    expect(profileUpdateRequestSchema.parse({ phone: '0049 2381 123456' }).phone).toBe('+492381123456')
  })

  it('drops a trunk prefix written as (0) after the country code', () => {
    expect(profileUpdateRequestSchema.parse({ phone: '+44 (0)20 7946 0000' }).phone).toBe('+442079460000')
  })

  it('rejects a phone number without a country code', () => {
    const parsed = profileUpdateRequestSchema.safeParse({ phone: '212 555 0100' })
    expect(parsed.error?.issues[0]?.message).toBe('Enter your phone number with its country code, e.g. +1 212 555 0100')
  })

  it('accepts null to remove the phone number', () => {
    expect(profileUpdateRequestSchema.parse({ phone: null })).toEqual({ phone: null })
  })
})

describe('profileUpdateRequestSchema names', () => {
  it('trims the first and last name', () => {
    expect(profileUpdateRequestSchema.parse({ firstName: ' Ada ', lastName: ' Lovelace ' })).toEqual({ firstName: 'Ada', lastName: 'Lovelace' })
  })

  it('rejects an empty first name', () => {
    expect(profileUpdateRequestSchema.safeParse({ firstName: '  ' }).error?.issues[0]?.message).toBe('Enter your first name')
  })

  it('rejects an empty last name', () => {
    expect(profileUpdateRequestSchema.safeParse({ lastName: '' }).error?.issues[0]?.message).toBe('Enter your last name')
  })
})

describe('profileUpdateRequestSchema birthday', () => {
  it('accepts a birthday as a calendar date', () => {
    expect(profileUpdateRequestSchema.parse({ birthday: '1990-03-14' })).toEqual({ birthday: '1990-03-14' })
  })

  it('rejects a day the month does not have', () => {
    expect(profileUpdateRequestSchema.safeParse({ birthday: '1990-02-30' }).error?.issues[0]?.message).toBe('Enter a valid birthday')
  })

  it('rejects a birthday in the future', () => {
    expect(profileUpdateRequestSchema.safeParse({ birthday: '2999-01-01' }).error?.issues[0]?.message).toBe('Enter a valid birthday')
  })

  it('accepts null to remove the birthday', () => {
    expect(profileUpdateRequestSchema.parse({ birthday: null })).toEqual({ birthday: null })
  })
})

const id = '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'

describe('ownProfileSchema', () => {
  it('accepts a profile not set up yet', () => {
    const profile = { id, email: 'ada@example.com', firstName: null, lastName: null, avatarUrl: null, birthday: null, phone: null, joinedAt: '2026-12-21T09:00:00.000Z' }
    expect(ownProfileSchema.parse(profile)).toEqual(profile)
  })

  it('accepts a complete profile with the birthday year and phone number', () => {
    const profile = {
      id, email: 'ada@example.com', firstName: 'Ada', lastName: 'Lovelace', avatarUrl: '/avatars/a.jpg',
      birthday: '1990-03-14', phone: '+12125550100', joinedAt: '2026-12-21T09:00:00.000Z',
    }
    expect(ownProfileSchema.parse(profile)).toEqual(profile)
  })
})

describe('userProfileSchema', () => {
  it('carries the birthday as month and day only, and no phone number or email', () => {
    const follows = { link: `partiful-clone://u/${id}`, followerCount: 2, followingCount: 1, viewerFollows: true, viewerBlocks: false }
    const shown = userProfileSchema.parse({
      id, firstName: 'Ada', lastName: 'Lovelace', avatarUrl: null, birthday: { month: 3, day: 14 },
      joinedAt: '2026-12-21T09:00:00.000Z', phone: '+12125550100', email: 'ada@example.com', ...follows,
    })
    expect(shown).toEqual({
      id, firstName: 'Ada', lastName: 'Lovelace', avatarUrl: null, birthday: { month: 3, day: 14 }, joinedAt: '2026-12-21T09:00:00.000Z', ...follows,
    })
  })

  it('rejects a negative Follower count', () => {
    const profile = {
      id, firstName: 'Ada', lastName: 'Lovelace', avatarUrl: null, birthday: null, joinedAt: '2026-12-21T09:00:00.000Z',
      link: `partiful-clone://u/${id}`, followerCount: -1, followingCount: 0, viewerFollows: false, viewerBlocks: false,
    }

    expect(userProfileSchema.safeParse(profile).success).toBe(false)
  })
})

describe('profileLink', () => {
  it('is the custom-scheme deep link to the User\'s profile', () => {
    expect(profileLink(id)).toBe(`partiful-clone://u/${id}`)
  })
})
