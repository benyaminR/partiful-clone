import { formatSpotsLeft, stepPlusOnes } from './plus-ones'

describe('stepPlusOnes', () => {
  it('adds and removes a Plus One', () => {
    expect(stepPlusOnes(1, 1, 3)).toBe(2)
    expect(stepPlusOnes(2, -1, 3)).toBe(1)
  })

  it('stops at the Event\'s Plus One limit', () => {
    expect(stepPlusOnes(3, 1, 3)).toBe(3)
  })

  it('stops at no Plus Ones', () => {
    expect(stepPlusOnes(0, -1, 3)).toBe(0)
  })

  it('brings the count down to a limit the Host lowered', () => {
    expect(stepPlusOnes(4, 0, 2)).toBe(2)
  })
})

describe('formatSpotsLeft', () => {
  it('says nothing about spots when Capacity is Unlimited', () => {
    expect(formatSpotsLeft({ spotsLeft: null, waitlistEnabled: false })).toBeNull()
  })

  it('counts the spots left', () => {
    expect(formatSpotsLeft({ spotsLeft: 3, waitlistEnabled: false })).toBe('3 spots left')
    expect(formatSpotsLeft({ spotsLeft: 1, waitlistEnabled: true })).toBe('1 spot left')
  })

  it('says the Event is full when the Waitlist is off', () => {
    expect(formatSpotsLeft({ spotsLeft: 0, waitlistEnabled: false })).toBe('Event is full')
  })

  it('offers the Waitlist when the Event is full and the Waitlist is on', () => {
    expect(formatSpotsLeft({ spotsLeft: 0, waitlistEnabled: true })).toBe('Event is full: RSVP Going to join the Waitlist')
  })
})
