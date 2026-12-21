import { hostActionBarEntries, pendingBadgeCount } from './host-action-bar-entries'

const noGuests = { Invited: 0, Going: 0, Maybe: 0, 'Can\'t Go': 0, Pending: 0, Declined: 0, Waitlisted: 0 }

const page = (viewerRole: 'Host' | 'Cohost' | null, requiresGuestApproval: boolean, pending = 0) =>
  ({ viewerRole, requiresGuestApproval, guestListPreview: { counts: { ...noGuests, Pending: pending }, guests: [] } })

describe('hostActionBarEntries', () => {
  it('gives the Host Edit, Blast, Invite and More', () => {
    expect(hostActionBarEntries(page('Host', false))).toEqual(['Edit', 'Blast', 'Invite', 'More'])
  })

  it('adds Pending for an Event that requires Guest Approval', () => {
    expect(hostActionBarEntries(page('Host', true))).toEqual(['Edit', 'Blast', 'Pending', 'Invite', 'More'])
  })

  it('keeps Pending while Pending Guests wait, even once the Event no longer requires approval', () => {
    expect(hostActionBarEntries(page('Host', false, 2))).toEqual(['Edit', 'Blast', 'Pending', 'Invite', 'More'])
  })

  it('gives a Cohost the same host controls', () => {
    expect(hostActionBarEntries(page('Cohost', true))).toEqual(['Edit', 'Blast', 'Pending', 'Invite', 'More'])
  })

  it('gives Guests and every other viewer no host controls', () => {
    expect(hostActionBarEntries(page(null, true, 3))).toEqual([])
  })
})

describe('pendingBadgeCount', () => {
  it('counts the Pending Guests for the badge on Pending', () => {
    expect(pendingBadgeCount(page('Host', true, 3))).toBe(3)
  })

  it('shows no badge when no Guest is Pending', () => {
    expect(pendingBadgeCount(page('Host', true))).toBeNull()
  })
})
