import { describe, expect, it } from 'vitest'
import { formatEventTime } from './format-event-time.ts'

describe('formatEventTime', () => {
  it('shows the start in the Event timezone, with the zone', () => {
    expect(formatEventTime({ startsAt: '2027-01-16T00:00:00.000Z', endsAt: null, timezone: 'America/New_York' }))
      .toBe('Fri, Jan 15, 2027 · 7:00 PM EST')
  })

  it('shows an end on the same day as a time range', () => {
    expect(formatEventTime({ startsAt: '2027-01-16T00:00:00.000Z', endsAt: '2027-01-16T04:30:00.000Z', timezone: 'America/New_York' }))
      .toBe('Fri, Jan 15, 2027 · 7:00 PM – 11:30 PM EST')
  })

  it('shows an end on another day with its date', () => {
    expect(formatEventTime({ startsAt: '2027-01-16T00:00:00.000Z', endsAt: '2027-01-16T07:00:00.000Z', timezone: 'America/New_York' }))
      .toBe('Fri, Jan 15, 2027 · 7:00 PM – Sat, Jan 16, 2027 · 2:00 AM EST')
  })

  it('uses the zone\'s own abbreviation or offset', () => {
    expect(formatEventTime({ startsAt: '2027-07-04T18:00:00.000Z', endsAt: null, timezone: 'Europe/Berlin' }))
      .toBe('Sun, Jul 4, 2027 · 8:00 PM GMT+2')
  })
})
