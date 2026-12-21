import { describe, expect, it } from 'vitest'
import { createEventRequestSchema, eventSchema } from './events.ts'
import { LOCATION_SEARCH_MIN_LENGTH, locationSuggestionsQuerySchema, locationSuggestionsResponseSchema } from './locations.ts'

const valid = {
  title: 'Ada\'s birthday',
  startsAt: '2027-01-15T19:00:00-05:00',
  timezone: 'America/New_York',
}

describe('createEventRequestSchema: location coordinates', () => {
  it('accepts a picked Location Suggestion\'s label and coordinates', () => {
    const parsed = createEventRequestSchema.parse({
      ...valid, locationText: 'Prospect Park, Brooklyn', locationCoordinates: { latitude: 40.6602, longitude: -73.969 },
    })
    expect(parsed).toMatchObject({ locationText: 'Prospect Park, Brooklyn', locationCoordinates: { latitude: 40.6602, longitude: -73.969 } })
  })

  it('accepts a free-text location without coordinates', () => {
    const parsed = createEventRequestSchema.parse({ ...valid, locationText: 'My backyard' })
    expect(parsed.locationText).toBe('My backyard')
    expect(parsed.locationCoordinates).toBeUndefined()
  })

  it('rejects coordinates without a location', () => {
    const parsed = createEventRequestSchema.safeParse({ ...valid, locationCoordinates: { latitude: 40.6602, longitude: -73.969 } })
    expect(parsed.error?.issues[0]?.message).toBe('Coordinates need a location')
  })

  it('rejects coordinates off the globe', () => {
    expect(createEventRequestSchema.safeParse({ ...valid, locationText: 'Nowhere', locationCoordinates: { latitude: 91, longitude: 0 } }).success).toBe(false)
    expect(createEventRequestSchema.safeParse({ ...valid, locationText: 'Nowhere', locationCoordinates: { latitude: 0, longitude: -181 } }).success).toBe(false)
  })
})

describe('eventSchema: location coordinates', () => {
  it('answers an Event\'s coordinates, or null for a free-text location', () => {
    expect(eventSchema.shape.locationCoordinates.parse({ latitude: 40.6602, longitude: -73.969 })).toEqual({ latitude: 40.6602, longitude: -73.969 })
    expect(eventSchema.shape.locationCoordinates.parse(null)).toBeNull()
  })
})

describe('locationSuggestionsQuerySchema', () => {
  it('accepts a trimmed query of at least three characters', () => {
    expect(LOCATION_SEARCH_MIN_LENGTH).toBe(3)
    expect(locationSuggestionsQuerySchema.parse({ query: '  Prospect Park ' })).toEqual({ query: 'Prospect Park' })
  })

  it('rejects a query shorter than three characters', () => {
    expect(locationSuggestionsQuerySchema.safeParse({ query: ' Pr ' }).error?.issues[0]?.message).toBe('Type at least 3 characters')
    expect(locationSuggestionsQuerySchema.safeParse({}).success).toBe(false)
  })
})

describe('locationSuggestionsResponseSchema', () => {
  it('accepts Location Suggestions with a label and coordinates', () => {
    const response = { suggestions: [{ label: 'Prospect Park, Brooklyn, New York', latitude: 40.6602, longitude: -73.969, city: 'City of New York' }] }
    expect(locationSuggestionsResponseSchema.parse(response)).toEqual(response)
  })
})
