import { formatGuestCounts, initialsOf } from './guest-list-preview'

const noGuests = { Invited: 0, Going: 0, Maybe: 0, 'Can\'t Go': 0, Pending: 0, Declined: 0, Waitlisted: 0 }

describe('formatGuestCounts', () => {
  it('lists the Guest Statuses that have Guests, Going first', () => {
    expect(formatGuestCounts({ ...noGuests, Maybe: 1, Going: 12, 'Can\'t Go': 3 })).toBe('12 Going · 1 Maybe · 3 Can\'t Go')
  })

  it('includes Invited and Waitlisted Guests', () => {
    expect(formatGuestCounts({ ...noGuests, Going: 2, Waitlisted: 1, Invited: 4 })).toBe('2 Going · 4 Invited · 1 Waitlisted')
  })

  it('keeps Pending and Declined Guests out of the preview', () => {
    expect(formatGuestCounts({ ...noGuests, Going: 1, Pending: 2, Declined: 1 })).toBe('1 Going')
  })

  it('says so when nobody has RSVPed', () => {
    expect(formatGuestCounts(noGuests)).toBe('No RSVPs yet')
  })
})

describe('initialsOf', () => {
  it('takes the first letters of the first two words', () => {
    expect(initialsOf('ada lovelace byron')).toBe('AL')
  })

  it('takes the first letter of a single name', () => {
    expect(initialsOf('grace')).toBe('G')
  })

  it('gives a placeholder for a blank name', () => {
    expect(initialsOf('  ')).toBe('?')
  })
})
