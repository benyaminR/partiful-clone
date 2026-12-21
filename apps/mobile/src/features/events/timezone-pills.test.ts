import { timezonePills } from './timezone-pills'

const event = { startsAt: '2027-01-16T00:00:00.000Z', timezone: 'America/New_York' }

describe('timezonePills', () => {
  it('offers the Event zone and the viewer zone when they differ', () => {
    expect(timezonePills(event, 'America/Los_Angeles')).toEqual([
      { timezone: 'America/New_York', label: 'Event time (EST)' },
      { timezone: 'America/Los_Angeles', label: 'Your time (PST)' },
    ])
  })

  it('offers only the Event zone when the viewer is in it', () => {
    expect(timezonePills(event, 'America/New_York')).toEqual([{ timezone: 'America/New_York', label: 'Event time (EST)' }])
  })

  it('names each zone as it reads on the day the Event starts', () => {
    expect(timezonePills({ startsAt: '2027-07-16T00:00:00.000Z', timezone: 'America/New_York' }, 'America/Los_Angeles')).toEqual([
      { timezone: 'America/New_York', label: 'Event time (EDT)' },
      { timezone: 'America/Los_Angeles', label: 'Your time (PDT)' },
    ])
  })
})
