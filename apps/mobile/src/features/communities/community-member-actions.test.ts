import { communityMemberActions } from './community-member-actions'

const owner = { id: 'owner', displayName: 'ada', role: 'Owner' as const }
const admin = { id: 'admin', displayName: 'grace', role: 'Admin' as const }
const member = { id: 'member', displayName: 'linus', role: 'Member' as const }

describe('communityMemberActions', () => {
  it('lets the Owner make a Member an Admin, or remove them', () => {
    expect(communityMemberActions(owner, member)).toEqual(['Make Admin', 'Remove'])
  })

  it('lets an Admin make another Admin a Member again, or remove them', () => {
    expect(communityMemberActions(admin, { ...admin, id: 'other-admin' })).toEqual(['Make Member', 'Remove'])
  })

  it('offers nothing on the Owner, whose role never changes', () => {
    expect(communityMemberActions(admin, owner)).toEqual([])
    expect(communityMemberActions(owner, owner)).toEqual([])
  })

  it('lets a Member or Admin leave the Community', () => {
    expect(communityMemberActions(member, member)).toEqual(['Leave'])
    expect(communityMemberActions(admin, admin)).toEqual(['Leave'])
  })

  it('offers a Member nothing on other Community Members', () => {
    expect(communityMemberActions(member, admin)).toEqual([])
    expect(communityMemberActions(member, { ...member, id: 'other-member' })).toEqual([])
  })

  it('offers a viewer who is not a Community Member nothing', () => {
    expect(communityMemberActions(undefined, member)).toEqual([])
  })
})
