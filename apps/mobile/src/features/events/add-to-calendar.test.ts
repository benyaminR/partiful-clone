import { calendarFileUrl, deviceCalendarEvent, hasCalendarFile } from './add-to-calendar'

const event = {
  id: '8f14e45f-ceea-467f-a0e6-6f9b3c1a2d4e',
  title: 'Ada\'s birthday',
  startsAt: '2027-01-16T00:00:00.000Z',
  endsAt: '2027-01-16T04:30:00.000Z',
  timezone: 'America/New_York',
  locationText: 'Ada\'s place, Brooklyn',
  description: 'Bring cake',
  link: 'partiful-clone://e/8f14e45f-ceea-467f-a0e6-6f9b3c1a2d4e',
}

describe('deviceCalendarEvent', () => {
  it('gives the device calendar the Event\'s title, start, end, timezone, location, description and Event Link', () => {
    expect(deviceCalendarEvent(event)).toEqual({
      title: 'Ada\'s birthday',
      startDate: new Date('2027-01-16T00:00:00.000Z'),
      endDate: new Date('2027-01-16T04:30:00.000Z'),
      timeZone: 'America/New_York',
      location: 'Ada\'s place, Brooklyn',
      notes: 'Bring cake',
      url: 'partiful-clone://e/8f14e45f-ceea-467f-a0e6-6f9b3c1a2d4e',
    })
  })

  it('ends an Event without an end 6 hours after it starts', () => {
    expect(deviceCalendarEvent({ ...event, endsAt: null }).endDate).toEqual(new Date('2027-01-16T06:00:00.000Z'))
  })

  it('leaves out a missing location and description', () => {
    const added = deviceCalendarEvent({ ...event, locationText: null, description: null })
    expect(added).not.toHaveProperty('location')
    expect(added).not.toHaveProperty('notes')
  })
})

describe('calendarFileUrl', () => {
  it('is the Event\'s Calendar File on the API', () => {
    expect(calendarFileUrl('http://localhost:4000', event.id)).toBe('http://localhost:4000/e/8f14e45f-ceea-467f-a0e6-6f9b3c1a2d4e/calendar.ics')
  })
})

describe('hasCalendarFile', () => {
  it('is true for a Published or Cancelled Event and false for a Draft, whose Calendar File the API does not serve', () => {
    expect(hasCalendarFile({ status: 'Published' })).toBe(true)
    expect(hasCalendarFile({ status: 'Cancelled' })).toBe(true)
    expect(hasCalendarFile({ status: 'Draft' })).toBe(false)
  })
})
