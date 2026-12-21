import { formatRsvpDeadline, offeredRsvpGuestStatuses, rsvpButtonLook } from './rsvp-bar'

describe('offeredRsvpGuestStatuses', () => {
  it('offers Going, Maybe and Can\'t Go while Maybe is enabled', () => {
    expect(offeredRsvpGuestStatuses({ isMaybeEnabled: true })).toEqual(['Going', 'Maybe', 'Can\'t Go'])
  })

  it('hides Maybe when it is disabled', () => {
    expect(offeredRsvpGuestStatuses({ isMaybeEnabled: false })).toEqual(['Going', 'Can\'t Go'])
  })

  it('offers no Going on a ticketed Event, where a Ticket makes the Guest Going', () => {
    expect(offeredRsvpGuestStatuses({ isMaybeEnabled: true }, { isTicketed: true })).toEqual(['Maybe', 'Can\'t Go'])
    expect(offeredRsvpGuestStatuses({ isMaybeEnabled: false }, { isTicketed: true })).toEqual(['Can\'t Go'])
  })
})

describe('rsvpButtonLook', () => {
  it('labels Classic buttons with the Guest Status alone', () => {
    expect(rsvpButtonLook('Classic', 'Going')).toEqual({ label: 'Going', chosenColor: '#111' })
    expect(rsvpButtonLook('Classic', 'Can\'t Go')).toEqual({ label: 'Can\'t Go', chosenColor: '#111' })
  })

  it('puts hearts on Hearts buttons', () => {
    expect(rsvpButtonLook('Hearts', 'Going')).toEqual({ label: '💖 Going', chosenColor: '#e0457b' })
    expect(rsvpButtonLook('Hearts', 'Maybe')).toEqual({ label: '💛 Maybe', chosenColor: '#e0457b' })
    expect(rsvpButtonLook('Hearts', 'Can\'t Go')).toEqual({ label: '💔 Can\'t Go', chosenColor: '#e0457b' })
  })

  it('puts emojis on Emojis buttons', () => {
    expect(rsvpButtonLook('Emojis', 'Going')).toEqual({ label: '🎉 Going', chosenColor: '#6c4ee3' })
    expect(rsvpButtonLook('Emojis', 'Maybe')).toEqual({ label: '🤔 Maybe', chosenColor: '#6c4ee3' })
    expect(rsvpButtonLook('Emojis', 'Can\'t Go')).toEqual({ label: '😢 Can\'t Go', chosenColor: '#6c4ee3' })
  })
})

describe('formatRsvpDeadline', () => {
  it('names the RSVP Deadline in the Event\'s timezone', () => {
    expect(formatRsvpDeadline('2027-01-15T17:00:00.000Z', 'America/New_York')).toBe('RSVP by Fri, Jan 15, 2027 · 12:00 PM EST')
  })
})
