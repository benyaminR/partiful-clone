import { offersRemindMe } from './remind-me'

const now = new Date('2027-01-15T12:00:00.000Z')
const publicEvent = { status: 'Published', visibility: 'Public', startsAt: '2027-01-16T00:00:00.000Z', isDateTbd: false } as const

describe('offersRemindMe', () => {
  it('offers Remind me on a Published Public Event that has not started', () => {
    expect(offersRemindMe(publicEvent, now)).toBe(true)
  })

  it('does not offer it once the Event has started', () => {
    expect(offersRemindMe({ ...publicEvent, startsAt: '2027-01-15T11:00:00.000Z' }, now)).toBe(false)
  })

  it('does not offer it on a Private Event', () => {
    expect(offersRemindMe({ ...publicEvent, visibility: 'Private' }, now)).toBe(false)
  })

  it('does not offer it on a Draft or Cancelled Event', () => {
    expect(offersRemindMe({ ...publicEvent, status: 'Draft' }, now)).toBe(false)
    expect(offersRemindMe({ ...publicEvent, status: 'Cancelled' }, now)).toBe(false)
  })

  it('does not offer it while the Event shows "Date TBD"', () => {
    expect(offersRemindMe({ ...publicEvent, isDateTbd: true }, now)).toBe(false)
  })
})
