import { linkableCommunities } from './linkable-communities'

const summary = (id: string, name: string, role: 'Owner' | 'Admin' | 'Member') =>
  ({ id: `${id}f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10`, name, avatarUrl: null, memberCount: 3, role })

describe('linkableCommunities', () => {
  it('lists the Communities the User owns, then the ones they are an Admin of, leaving out the ones they are only a Member of', () => {
    const owned = summary('1', 'Brooklyn Runners', 'Owner')
    const admin = summary('2', 'Queens Cyclists', 'Admin')
    const member = summary('3', 'Book club', 'Member')

    expect(linkableCommunities({ owned: [owned], joined: [member, admin] })).toEqual([owned, admin])
  })

  it('lists nothing to a User who owns no Community and is no Admin', () => {
    expect(linkableCommunities({ owned: [], joined: [summary('3', 'Book club', 'Member')] })).toEqual([])
  })
})
