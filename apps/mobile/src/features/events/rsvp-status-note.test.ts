import { rsvpStatusNote } from './rsvp-status-note'

describe('rsvpStatusNote', () => {
  it('tells a Pending Guest they are waiting for the Host\'s approval', () => {
    expect(rsvpStatusNote('Pending')).toBe('Waiting for the Host\'s approval')
  })

  it('tells a Declined Guest the Host declined their RSVP', () => {
    expect(rsvpStatusNote('Declined')).toBe('The Host declined your RSVP')
  })

  it.each(['Going', 'Maybe', 'Can\'t Go', 'Invited', null] as const)('says nothing to a viewer whose Guest Status is %s', (guestStatus) => {
    expect(rsvpStatusNote(guestStatus)).toBeUndefined()
  })
})
