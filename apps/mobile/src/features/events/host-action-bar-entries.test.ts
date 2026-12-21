import { hostActionBarEntries } from './host-action-bar-entries'

describe('hostActionBarEntries', () => {
  it('gives the Host Edit, Invite and More, leaving out Blast and Pending until they are built', () => {
    expect(hostActionBarEntries({ viewerRole: 'Host' })).toEqual(['Edit', 'Invite', 'More'])
  })

  it('gives a Cohost the same host controls', () => {
    expect(hostActionBarEntries({ viewerRole: 'Cohost' })).toEqual(['Edit', 'Invite', 'More'])
  })

  it('gives Guests and every other viewer no host controls', () => {
    expect(hostActionBarEntries({ viewerRole: null })).toEqual([])
  })
})
