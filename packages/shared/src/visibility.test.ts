import { describe, expect, it } from 'vitest'
import { GUEST_LIST_DISPLAYS, VISIBILITIES, createEventRequestSchema, displayAndPrivacyRequestSchema } from './events.ts'
import { locationSuggestionSchema } from './locations.ts'
import { guestListSchema } from './rsvps.ts'

describe('VISIBILITIES and GUEST_LIST_DISPLAYS', () => {
  it('offers Private and Public', () => {
    expect(VISIBILITIES).toEqual(['Private', 'Public'])
  })

  it('offers All Guests, Going only and Hosts only', () => {
    expect(GUEST_LIST_DISPLAYS).toEqual(['All Guests', 'Going only', 'Hosts only'])
  })
})

describe('displayAndPrivacyRequestSchema', () => {
  const valid = { visibility: 'Public', guestListDisplay: 'Going only', isAddressHiddenUntilGoing: true }

  it('accepts a Visibility, a Guest List Display and whether the address is hidden until Going', () => {
    expect(displayAndPrivacyRequestSchema.parse(valid)).toEqual(valid)
  })

  it('rejects a Guest List Display that is not one of the three', () => {
    const parsed = displayAndPrivacyRequestSchema.safeParse({ ...valid, guestListDisplay: 'Friends only' })
    expect(parsed.error?.issues[0]?.message).toBe('Choose All Guests, Going only or Hosts only')
  })

  it('rejects a request that leaves out whether the address is hidden', () => {
    expect(displayAndPrivacyRequestSchema.safeParse({ visibility: 'Private', guestListDisplay: 'All Guests' }).success).toBe(false)
  })
})

describe('createEventRequestSchema: location city', () => {
  const valid = { title: 'Rooftop drinks', startsAt: '2027-01-15T19:00:00-05:00', timezone: 'America/New_York' }

  it('keeps the city of the picked Location Suggestion', () => {
    expect(createEventRequestSchema.parse({ ...valid, locationText: 'Holloway Rooftop, Brooklyn', locationCity: 'Brooklyn' }).locationCity).toBe('Brooklyn')
  })

  it('rejects a city without a location', () => {
    const parsed = createEventRequestSchema.safeParse({ ...valid, locationCity: 'Brooklyn' })
    expect(parsed.error?.issues[0]?.message).toBe('A city needs a location')
  })
})

describe('locationSuggestionSchema', () => {
  it('accepts a Location Suggestion with no city', () => {
    expect(locationSuggestionSchema.parse({ label: 'Somewhere', latitude: 1, longitude: 2, city: null }).city).toBeNull()
  })
})

describe('guestListSchema', () => {
  it('accepts Guests with their Guest Status and Plus Ones', () => {
    const guest = { id: '0b8f7d0e-4c1a-4b8e-9a51-3f0f0f3b2a11', displayName: 'ada', guestStatus: 'Going', plusOnes: 1 }
    expect(guestListSchema.parse({ guests: [guest] })).toEqual({ guests: [guest] })
  })
})
