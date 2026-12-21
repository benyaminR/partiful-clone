import { readRsvpOptionsInput, toRsvpOptionsInput, type RsvpOptionsInput } from './rsvp-options-input'

const filled: RsvpOptionsInput = {
  isMaybeEnabled: false,
  rsvpButtonStyle: 'Emojis',
  hasRsvpDeadline: true,
  rsvpDeadlineDate: '2027-01-15',
  rsvpDeadlineTime: '12:00',
  timezone: 'America/New_York',
}

describe('readRsvpOptionsInput', () => {
  it('turns the RSVP deadline\'s date and time in the Event timezone into UTC', () => {
    expect(readRsvpOptionsInput(filled)).toEqual({
      isValid: true,
      request: { isMaybeEnabled: false, rsvpButtonStyle: 'Emojis', rsvpDeadline: '2027-01-15T17:00:00.000Z' },
    })
  })

  it('sends no RSVP deadline when the toggle is off, whatever the fields hold', () => {
    const reading = readRsvpOptionsInput({ ...filled, hasRsvpDeadline: false, rsvpDeadlineDate: 'nonsense' })
    expect(reading).toEqual({ isValid: true, request: { isMaybeEnabled: false, rsvpButtonStyle: 'Emojis', rsvpDeadline: null } })
  })

  it('asks for the date as YYYY-MM-DD', () => {
    expect(readRsvpOptionsInput({ ...filled, rsvpDeadlineDate: '15/01/2027' }))
      .toEqual({ isValid: false, message: 'Enter the RSVP deadline date as YYYY-MM-DD' })
  })

  it('asks for the time as HH:MM', () => {
    expect(readRsvpOptionsInput({ ...filled, rsvpDeadlineTime: '7pm' }))
      .toEqual({ isValid: false, message: 'Enter the RSVP deadline time as HH:MM (24-hour)' })
  })
})

describe('toRsvpOptionsInput', () => {
  it('fills the fields with the Event\'s RSVP Options, the deadline in the Event timezone', () => {
    expect(toRsvpOptionsInput({ isMaybeEnabled: false, rsvpButtonStyle: 'Emojis', rsvpDeadline: '2027-01-15T17:00:00.000Z' }, 'America/New_York'))
      .toEqual(filled)
  })

  it('leaves the RSVP deadline off and its fields blank when there is none', () => {
    expect(toRsvpOptionsInput({ isMaybeEnabled: true, rsvpButtonStyle: 'Classic', rsvpDeadline: null }, 'America/New_York')).toEqual({
      isMaybeEnabled: true, rsvpButtonStyle: 'Classic', hasRsvpDeadline: false, rsvpDeadlineDate: '', rsvpDeadlineTime: '', timezone: 'America/New_York',
    })
  })
})
