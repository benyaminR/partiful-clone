import { describe, expect, it } from 'vitest'
import { EFFECTS, THEMES, TITLE_FONTS, createEventRequestSchema, eventLink, eventSchema, updateEventRequestSchema } from './events.ts'

describe('createEventRequestSchema', () => {
  const valid = {
    title: 'Ada\'s birthday',
    startsAt: '2027-01-15T19:00:00-05:00',
    timezone: 'America/New_York',
  }

  it('accepts a title, a start date/time and a timezone, with no end, location or description', () => {
    expect(createEventRequestSchema.parse(valid)).toEqual({
      ...valid, startsAt: '2027-01-16T00:00:00.000Z', titleFont: 'Classic', theme: 'Midnight', effect: 'None',
      capacity: null, waitlistEnabled: false, plusOneLimit: 0, customFields: [], sections: [], requiresGuestApproval: false,
    })
  })

  it('accepts a Host\'s choice to require Guest Approval', () => {
    expect(createEventRequestSchema.parse({ ...valid, requiresGuestApproval: true }).requiresGuestApproval).toBe(true)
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
      locationCoordinates: null,
      locationCity: null,
      description: null,
      titleFont: 'Classic',
      theme: 'Midnight',
      effect: 'None',
      host: { id: '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'ada' },
      viewerRole: 'Host',
      cover: null,
      capacity: null,
      waitlistEnabled: false,
      plusOneLimit: 0,
      requiresGuestApproval: false,
      visibility: 'Private',
      guestListDisplay: 'All Guests',
      isAddressHiddenUntilGoing: false,
      isDateTbd: false,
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
    expect(updateEventRequestSchema.parse({ ...valid, locationText: ' ' })).toEqual({
      ...valid, startsAt: '2027-01-16T01:00:00.000Z', titleFont: 'Classic', theme: 'Midnight', effect: 'None',
      capacity: null, waitlistEnabled: false, plusOneLimit: 0, customFields: [], sections: [], requiresGuestApproval: false,
    })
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

describe('Event styling: Title Font, Theme and Effect', () => {
  const valid = {
    title: 'Ada\'s birthday',
    startsAt: '2027-01-15T19:00:00-05:00',
    timezone: 'America/New_York',
  }

  it('offers eight Title Fonts, Classic, Eclectic, Fancy, Digital and Literary among them', () => {
    expect(TITLE_FONTS).toHaveLength(8)
    expect(TITLE_FONTS).toEqual(expect.arrayContaining(['Classic', 'Eclectic', 'Fancy', 'Digital', 'Literary']))
  })

  it('offers twelve Themes, each a solid, a gradient or a texture', () => {
    expect(THEMES).toHaveLength(12)
    expect(new Set(THEMES.map((theme) => theme.kind))).toEqual(new Set(['solid', 'gradient', 'texture']))
    expect(new Set(THEMES.map((theme) => theme.name)).size).toBe(12)
  })

  it('offers None and six animated Effects: confetti, snow, hearts, sparkles, bubbles and stars', () => {
    expect(EFFECTS).toEqual(['None', 'Confetti', 'Snow', 'Hearts', 'Sparkles', 'Bubbles', 'Stars'])
  })

  it('gives a new Event the Classic Title Font, the Midnight Theme and no Effect when the Host picks none', () => {
    expect(createEventRequestSchema.parse(valid)).toMatchObject({ titleFont: 'Classic', theme: 'Midnight', effect: 'None' })
  })

  it('accepts the Title Font, Theme and Effect the Host picks', () => {
    const styled = { ...valid, titleFont: 'Digital', theme: THEMES[5]!.name, effect: 'Snow' }
    expect(createEventRequestSchema.parse(styled)).toMatchObject({ titleFont: 'Digital', theme: THEMES[5]!.name, effect: 'Snow' })
  })

  it('rejects a Title Font, Theme or Effect that is not offered', () => {
    expect(createEventRequestSchema.safeParse({ ...valid, titleFont: 'Comic Sans' }).error?.issues[0]?.message).toBe('Pick one of the Title Fonts')
    expect(createEventRequestSchema.safeParse({ ...valid, theme: 'Plaid' }).error?.issues[0]?.message).toBe('Pick one of the Themes')
    expect(createEventRequestSchema.safeParse({ ...valid, effect: 'Fireworks' }).error?.issues[0]?.message).toBe('Pick one of the Effects')
  })

  it('answers an Event with its Title Font, Theme and Effect', () => {
    expect(eventSchema.shape.titleFont.safeParse('Fancy').success).toBe(true)
    expect(eventSchema.shape.theme.safeParse(THEMES[11]!.name).success).toBe(true)
    expect(eventSchema.shape.effect.safeParse('Hearts').success).toBe(true)
  })
})

describe('Capacity, Waitlist and Plus One limit', () => {
  const valid = {
    title: 'Ada\'s birthday',
    startsAt: '2027-01-15T19:00:00-05:00',
    timezone: 'America/New_York',
  }

  it('gives a new Event Unlimited Capacity, no Waitlist and no Plus Ones when the Host sets none', () => {
    expect(createEventRequestSchema.parse(valid)).toMatchObject({ capacity: null, waitlistEnabled: false, plusOneLimit: 0 })
  })

  it('accepts the Capacity, Waitlist and Plus One limit the Host sets', () => {
    expect(createEventRequestSchema.parse({ ...valid, capacity: 20, waitlistEnabled: true, plusOneLimit: 2 }))
      .toMatchObject({ capacity: 20, waitlistEnabled: true, plusOneLimit: 2 })
  })

  it.each([0, -3, 2.5, Number.NaN, '12'])('rejects a Capacity of %j', (capacity) => {
    expect(createEventRequestSchema.safeParse({ ...valid, capacity }).error?.issues[0]?.message).toBe('Capacity must be at least 1, or Unlimited')
  })

  it.each([-1, 1.5])('rejects a Plus One limit of %j', (plusOneLimit) => {
    expect(createEventRequestSchema.safeParse({ ...valid, plusOneLimit }).error?.issues[0]?.message).toBe('The Plus One limit must be 0 or more')
  })

  it('answers an Event with its Capacity, Waitlist and Plus One limit', () => {
    expect(eventSchema.shape.capacity.safeParse(12).success).toBe(true)
    expect(eventSchema.shape.capacity.safeParse(null).success).toBe(true)
    expect(eventSchema.shape.waitlistEnabled.safeParse(true).success).toBe(true)
    expect(eventSchema.shape.plusOneLimit.safeParse(3).success).toBe(true)
  })
})
