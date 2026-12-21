import { describe, expect, it } from 'vitest'
import { createEventRequestSchema, eventLink, eventSchema, updateEventRequestSchema } from './events.ts'

describe('createEventRequestSchema', () => {
  const valid = {
    title: 'Ada\'s birthday',
    startsAt: '2027-01-15T19:00:00-05:00',
    timezone: 'America/New_York',
  }

  it('accepts a title, a start date/time and a timezone, with no end, location or description', () => {
    expect(createEventRequestSchema.parse(valid)).toEqual({ ...valid, startsAt: '2027-01-16T00:00:00.000Z' })
  })

  it('stores the start and end as UTC', () => {
    const parsed = createEventRequestSchema.parse({ ...valid, endsAt: '2027-01-15T23:30:00-05:00' })
    expect(parsed.startsAt).toBe('2027-01-16T00:00:00.000Z')
    expect(parsed.endsAt).toBe('2027-01-16T04:30:00.000Z')
  })

  it('accepts a free-text location and a description', () => {
    const parsed = createEventRequestSchema.parse({ ...valid, locationText: ' Ada\'s place, Brooklyn ', description: 'Bring snacks\nand a jacket' })
    expect(parsed.locationText).toBe('Ada\'s place, Brooklyn')
    expect(parsed.description).toBe('Bring snacks\nand a jacket')
  })

  it('rejects an Event without a title', () => {
    expect(createEventRequestSchema.safeParse({ ...valid, title: '   ' }).error?.issues[0]?.message).toBe('Give your Event a title')
  })

  it('rejects an Event without a start date/time', () => {
    const { startsAt: _, ...withoutStart } = valid
    expect(createEventRequestSchema.safeParse(withoutStart).success).toBe(false)
  })

  it('rejects an end before the start', () => {
    const parsed = createEventRequestSchema.safeParse({ ...valid, endsAt: '2027-01-15T18:00:00-05:00' })
    expect(parsed.error?.issues[0]?.message).toBe('The end must be after the start')
  })

  it('rejects a timezone that is not an IANA zone', () => {
    expect(createEventRequestSchema.safeParse({ ...valid, timezone: 'Mars/Olympus_Mons' }).success).toBe(false)
  })
})

describe('eventSchema', () => {
  it('accepts an Event as the API answers it', () => {
    const event = {
      id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
      status: 'Draft',
      title: 'Ada\'s birthday',
      startsAt: '2027-01-16T00:00:00.000Z',
      endsAt: null,
      timezone: 'America/New_York',
      locationText: null,
      description: null,
      host: { id: '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'ada' },
      viewerRole: 'Host',
      cover: null,
    }
    expect(eventSchema.parse(event)).toEqual(event)
  })

  it('tells whether the viewer is the Host, a Cohost, or neither', () => {
    expect(eventSchema.shape.viewerRole.safeParse('Host').success).toBe(true)
    expect(eventSchema.shape.viewerRole.safeParse('Cohost').success).toBe(true)
    expect(eventSchema.shape.viewerRole.safeParse(null).success).toBe(true)
    expect(eventSchema.shape.viewerRole.safeParse('Guest').success).toBe(false)
  })

  it('accepts an Event with a Poster as its Cover', () => {
    expect(eventSchema.shape.cover.parse({ kind: 'Poster', posterId: 'holiday-snowfall' })).toEqual({ kind: 'Poster', posterId: 'holiday-snowfall' })
  })

  it('rejects an unknown Event Status', () => {
    expect(eventSchema.shape.status.safeParse('Archived').success).toBe(false)
    expect(eventSchema.shape.status.safeParse('Published').success).toBe(true)
  })
})

describe('updateEventRequestSchema', () => {
  const valid = {
    title: 'Ada\'s 30th birthday',
    startsAt: '2027-01-15T20:00:00-05:00',
    timezone: 'America/New_York',
  }

  it('accepts the edited details, normalised like a new Event', () => {
    expect(updateEventRequestSchema.parse({ ...valid, locationText: ' ' })).toEqual({ ...valid, startsAt: '2027-01-16T01:00:00.000Z' })
  })

  it('rejects an edit that removes the title', () => {
    expect(updateEventRequestSchema.safeParse({ ...valid, title: '' }).error?.issues[0]?.message).toBe('Give your Event a title')
  })
})

describe('eventLink', () => {
  it('builds the custom-scheme deep link of an Event', () => {
    expect(eventLink('6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10')).toBe('partiful-clone://e/6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10')
  })
})
