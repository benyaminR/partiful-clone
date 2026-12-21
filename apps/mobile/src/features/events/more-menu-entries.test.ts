import { moreMenuEntries } from './more-menu-entries'

const hostView = { viewerRole: 'Host', status: 'Published', viewerGuestStatus: null, viewerHasMuted: false, isDateTbd: false } as const

describe('moreMenuEntries', () => {
  it('gives the Host of a Published Event every entry, Delete Event last', () => {
    expect(moreMenuEntries(hostView)).toEqual([
      'Event Settings', 'Clone Event', 'View questionnaire responses', 'Make Flyer', 'Add to calendar', 'Mute Event', 'Cancel Event', 'Delete Event',
    ])
  })

  it.each(['Draft', 'Cancelled'] as const)('offers no Cancel Event on a %s Event', (status) => {
    expect(moreMenuEntries({ ...hostView, status })).not.toContain('Cancel Event')
  })

  it.each(['Draft', 'Cancelled'] as const)('offers no Make Flyer on a %s Event, whose Event Link Guests cannot RSVP through', (status) => {
    expect(moreMenuEntries({ ...hostView, status })).not.toContain('Make Flyer')
  })

  it('never offers a Cohost Delete Event', () => {
    expect(moreMenuEntries({ ...hostView, viewerRole: 'Cohost' })).toEqual([
      'Event Settings', 'Clone Event', 'View questionnaire responses', 'Make Flyer', 'Add to calendar', 'Mute Event', 'Cancel Event',
    ])
  })

  it('offers Unmute Event once the viewer muted the Event', () => {
    const entries = moreMenuEntries({ ...hostView, viewerHasMuted: true })
    expect(entries).toContain('Unmute Event')
    expect(entries).not.toContain('Mute Event')
  })

  it('gives a Guest Add to calendar and Mute Event only', () => {
    expect(moreMenuEntries({ ...hostView, viewerRole: null, viewerGuestStatus: 'Going' })).toEqual(['Add to calendar', 'Mute Event'])
    expect(moreMenuEntries({ ...hostView, viewerRole: null, viewerGuestStatus: 'Invited', viewerHasMuted: true })).toEqual(['Add to calendar', 'Unmute Event'])
  })

  it('gives a viewer who is not a Guest Add to calendar only', () => {
    expect(moreMenuEntries({ ...hostView, viewerRole: null, viewerGuestStatus: null })).toEqual(['Add to calendar'])
  })

  it('offers no Add to calendar while the Event shows "Date TBD"', () => {
    expect(moreMenuEntries({ ...hostView, isDateTbd: true })).not.toContain('Add to calendar')
    expect(moreMenuEntries({ ...hostView, viewerRole: null, viewerGuestStatus: 'Going', isDateTbd: true })).toEqual(['Mute Event'])
  })
})
